import "../../zamek.js";
// POST /api/import-sad {akce: "zkontrolovat" | "ulozit" | "vratit"} — převod
// starého seznamu sad (sešit, Excel) do skladu.
//
// Rozdělení textu do polí dělá stránka (web/import.js: vždy deterministicky,
// nejasné řádky volitelně pomocníkem AI přes SimteGen.ai). Sem přichází už
// hotový, zákazníkem zkontrolovaný návrh — po řádcích, ne text. Server nic
// nehádá: ověří povinná pole, najde zákazníka, kterého servis už má, hlídá
// limit zkušebního období a zapíše sadu stejně jako průvodce Nová sada
// (sady.js), jen bez hloubek dezénu, které staré seznamy nemají.
//
//   zkontrolovat {radky}         → ke každému řádku existující zákazník
//                                  a „už v evidenci“; kolik sad zkušební
//                                  období ještě pojme. Nic nezapisuje.
//   ulozit {radky (≤ 50)}        → výsledek po řádcích: ulozeno / chyba / limit.
//                                  Vadný řádek neshodí ostatní.
//   vratit {sady, zakaznici}     → vrátí převod: jen vlastní sady uskladněné
//                                  před méně než 24 h a bez objednávky, jen
//                                  zákazníky založené před méně než 24 h, na
//                                  kterých nic nevisí.
//
// Žádná nová tabulka: převod je obyčejné sady a zákazníci. Vrácení pozná
// „čerstvé“ záznamy podle sloupce vytvoreno, historie převodů se neukládá.

import {
  bezDiakritiky, cislo, json, nactiNastaveni, novyKodSady, ocisti, odepriZapis,
  smiPsat, ted, zkontrolujLimit, DEN, SADY_SELECT, TYPY_PNEU,
} from "../../spolecne.js";
import { vyzadujPredplatne } from "../../predplatne.js";

const MAX_RADKU_ULOZENI = 50;
const MAX_RADKU_KONTROLY = 500;
const MAX_VRACENI = 500;

// Telefon se v seznamech píše všelijak („+420 601 000 101“, „601-000-101“).
// Porovnává se posledních devět číslic, české číslo bez předvolby.
function cislice(telefon) {
  const c = String(telefon == null ? "" : telefon).replace(/\D/g, "");
  return c.length >= 9 ? c.slice(-9) : "";
}

function klicJmena(jmeno) {
  return bezDiakritiky(jmeno).replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();
}

function klicRozmeru(rozmer) {
  return String(rozmer == null ? "" : rozmer).toUpperCase().replace(/[^0-9A-Z]/g, "");
}

// „205/55r16“ → „205/55 R16“: stejný tvar jako z průvodce Nová sada, aby
// hledání, sezónní přehled i štítek viděly jeden zápis.
function normalizujRozmer(rozmer) {
  const text = ocisti(rozmer, 30).toUpperCase().replace(/\s+/g, " ");
  const m = text.match(/^(\d{3})\s*\/\s*(\d{2})\s*(Z?R)\s*(\d{2}(?:[.,]5)?)\s*([A-Z]?)$/);
  if (!m) return text;
  return `${m[1]}/${m[2]} ${m[3]}${m[4]}${m[5]}`;
}

async function nactiTelo(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// Zákazníci servisu pro párování: jeden dotaz, párování v paměti. Malý
// servis má stovky zákazníků, ne statisíce.
async function zakazniciServisu(env, servisId) {
  const vysledek = await env.DB.prepare(
    "SELECT id, jmeno, telefon, vytvoreno FROM zakaznici WHERE uzivatel_id = ?"
  ).bind(servisId).all();
  return vysledek.results.map((z) => ({
    id: z.id, telefon: cislice(z.telefon), jmeno: klicJmena(z.jmeno),
  }));
}

// Stejný telefon = stejný člověk. Bez telefonu jen jediná shoda jména
// a jen tehdy, když si telefony neodporují — dva Novákové s různými čísly
// jsou dva zákazníci.
function najdiZakaznika(seznam, jmeno, telefon) {
  const tel = cislice(telefon);
  if (tel) {
    const podleTelefonu = seznam.find((z) => z.telefon === tel);
    if (podleTelefonu) return podleTelefonu;
  }
  const klic = klicJmena(jmeno);
  if (!klic) return null;
  const podleJmena = seznam.filter((z) => z.jmeno === klic && (!tel || !z.telefon));
  return podleJmena.length === 1 ? podleJmena[0] : null;
}

// Kolik sad smí ležet ve skladu, nebo null (placený servis limit nemá).
// Stejné pravidlo jako zkontrolujLimit ve spolecne.js.
function limitZkusebnihoObdobi(nastaveni, predplatne) {
  if (predplatne && predplatne.stav === "aktivni") return null;
  if (nastaveni.plan !== "zkusebni") return null;
  return Number(nastaveni.limit_sad) || 0;
}

async function zbyvaVeZkusebnim(env, servisId, nastaveni, predplatne) {
  if (limitZkusebnihoObdobi(nastaveni, predplatne) === null) return null;
  const { n } = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM sady WHERE uzivatel_id = ? AND stav = 'uskladneno'"
  ).bind(servisId).first();
  return Math.max(0, nastaveni.limit_sad - n);
}

export async function onRequestPost(context) {
  const { request, env, data } = context;
  if (!data.uzivatel) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  const stop = vyzadujPredplatne(context);
  if (stop) return stop;
  if (!smiPsat(data.servis)) return odepriZapis();

  const telo = await nactiTelo(request);
  if (!telo || typeof telo !== "object") {
    return json({ chyba: "Tělo požadavku musí být JSON.", kod: "pozadavek" }, 400);
  }
  const akce = ocisti(telo.akce, 20);
  if (akce === "zkontrolovat") return zkontrolovat(context, telo);
  if (akce === "ulozit") return ulozit(context, telo);
  if (akce === "vratit") return vratit(context, telo);
  return json({ chyba: "Neznámá akce.", kod: "pozadavek" }, 400);
}

// ----------------------------------------------------------- zkontrolovat
async function zkontrolovat(context, telo) {
  const { env, data } = context;
  const radky = Array.isArray(telo.radky) ? telo.radky : [];
  if (radky.length > MAX_RADKU_KONTROLY) {
    return json({ chyba: "Najednou převedete nejvýš 500 řádků. Rozdělte seznam na části.",
      kod: "import_moc_radku" }, 422);
  }
  const servisId = data.servis.id;
  const zakaznici = await zakazniciServisu(env, servisId);
  const uskladnene = await env.DB.prepare(
    "SELECT zakaznik_id, rozmer FROM sady WHERE uzivatel_id = ? AND stav = 'uskladneno'"
  ).bind(servisId).all();
  const sadyZakazniku = new Set(
    uskladnene.results.map((s) => `${s.zakaznik_id}|${klicRozmeru(s.rozmer)}`));
  const nastaveni = await nactiNastaveni(env, servisId);

  // Vrací jen čísla — žádné jméno ani telefon z evidence. Stránka už je
  // má ve vloženém textu a odpověď tak nic z kartotéky neprozradí.
  const vysledek = radky.map((r, i) => {
    const radek = r && typeof r === "object" ? r : {};
    const zakaznik = najdiZakaznika(zakaznici, ocisti(radek.jmeno, 80), ocisti(radek.telefon, 30));
    const rozmer = klicRozmeru(normalizujRozmer(radek.rozmer));
    return {
      radek: cislo(radek.radek, i + 1),
      zakaznik_id: zakaznik ? zakaznik.id : null,
      duplicita: !!zakaznik && !!rozmer && sadyZakazniku.has(`${zakaznik.id}|${rozmer}`),
    };
  });

  return json({
    radky: vysledek,
    zbyva: await zbyvaVeZkusebnim(env, servisId, nastaveni, data.predplatne),
  });
}

// ------------------------------------------------------------------ ulozit
async function ulozit(context, telo) {
  const { env, data } = context;
  const radky = Array.isArray(telo.radky) ? telo.radky : [];
  if (!radky.length) {
    return json({ chyba: "V seznamu není žádná sada k uložení.", kod: "import_prazdne" }, 422);
  }
  if (radky.length > MAX_RADKU_ULOZENI) {
    return json({ chyba: "Najednou uložíte nejvýš 50 sad.", kod: "import_moc_radku" }, 422);
  }
  const servisId = data.servis.id;
  const nastaveni = await nactiNastaveni(env, servisId);
  const zakaznici = await zakazniciServisu(env, servisId);
  const zaplaceno = telo.zaplaceno === false ? 0 : 1;
  const vysledky = [];
  const noviZakaznici = [];

  for (let i = 0; i < radky.length; i += 1) {
    const r = radky[i] && typeof radky[i] === "object" ? radky[i] : {};
    const radek = cislo(r.radek, i + 1);
    const jmeno = ocisti(r.jmeno, 80);
    const telefon = ocisti(r.telefon, 30);
    const rozmer = normalizujRozmer(r.rozmer);

    if (!jmeno) {
      vysledky.push({ radek, stav: "chyba", kod: "import_chybi_jmeno",
        chyba: "Chybí jméno zákazníka." });
      continue;
    }
    if (!rozmer) {
      vysledky.push({ radek, stav: "chyba", kod: "import_chybi_rozmer",
        chyba: "Chybí rozměr pneu." });
      continue;
    }
    // Limit před zákazníkem: řádek nad limitem nesmí nechat v kartotéce
    // zákazníka bez sady.
    const zamitnuti = await zkontrolujLimit(env, servisId, nastaveni, data.predplatne);
    if (zamitnuti) {
      vysledky.push({ radek, stav: "limit", kod: "import_limit", chyba: zamitnuti });
      continue;
    }

    let zakaznik = najdiZakaznika(zakaznici, jmeno, telefon);
    let novy = false;
    if (!zakaznik) {
      // Telefon je při převodu nepovinný: staré seznamy ho často nemají
      // (SPEC, odchylka). Doplní se při první úpravě zákazníka.
      const vlozeny = await env.DB.prepare(
        "INSERT INTO zakaznici (uzivatel_id, jmeno, telefon, email) VALUES (?, ?, ?, ?) RETURNING id"
      ).bind(servisId, jmeno, telefon, ocisti(r.email, 120)).first();
      zakaznik = { id: vlozeny.id, telefon: cislice(telefon), jmeno: klicJmena(jmeno) };
      zakaznici.push(zakaznik);
      noviZakaznici.push(vlozeny.id);
      novy = true;
    }

    const kod = await novyKodSady(env, servisId);
    const typ = TYPY_PNEU.includes(r.typ) ? r.typ : "zimni";
    const pocet = Math.min(Math.max(cislo(r.pocet_kusu, 4) || 4, 1), 8);
    const prijem = ted();
    // Zaplaceno hromadně za celý převod, nebo u jednotlivé sady z panelu.
    const zaplacenoSady = typeof r.zaplaceno === "boolean" ? (r.zaplaceno ? 1 : 0) : zaplaceno;
    const hodnoty = [
      servisId, zakaznik.id, kod,
      ocisti(r.spz, 15).toUpperCase(), ocisti(r.vozidlo, 60), typ,
      rozmer, pocet, ocisti(r.znacka, 60),
      r.na_discich === false ? 0 : 1,
      ocisti(r.pozice, 40).toUpperCase(), prijem, nastaveni.vychozi_cena, zaplacenoSady,
      ocisti(r.poznamka, 300),
    ];
    // Zkušební období: limit platí uvnitř samotného zápisu (bezpečnostní
    // recenze). Čtení počtu a zápis ve dvou krocích pustily souběžné
    // převody přes limit; podmíněný INSERT … SELECT … WHERE je v D1 jeden
    // příkaz, zápisy se neprolnou.
    const limitSad = limitZkusebnihoObdobi(nastaveni, data.predplatne);
    const sada = limitSad === null
      ? await env.DB.prepare(
        "INSERT INTO sady (uzivatel_id, zakaznik_id, kod, spz, vozidlo, typ, rozmer, " +
        "pocet_kusu, dezen, na_discich, pozice, datum_prijmu, cena_skladovani, zaplaceno, poznamka) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id"
      ).bind(...hodnoty).first()
      : await env.DB.prepare(
        "INSERT INTO sady (uzivatel_id, zakaznik_id, kod, spz, vozidlo, typ, rozmer, " +
        "pocet_kusu, dezen, na_discich, pozice, datum_prijmu, cena_skladovani, zaplaceno, poznamka) " +
        "SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? " +
        "WHERE (SELECT COUNT(*) FROM sady WHERE uzivatel_id = ? AND stav = 'uskladneno') < ? RETURNING id"
      ).bind(...hodnoty, servisId, limitSad).first();

    if (!sada) {
      // Limit zaplnil souběžný převod: zákazník založený právě kvůli této
      // sadě nesmí zůstat v kartotéce bez ní.
      if (novy) {
        await env.DB.prepare("DELETE FROM zakaznici WHERE uzivatel_id = ? AND id = ?")
          .bind(servisId, zakaznik.id).run();
        zakaznici.splice(zakaznici.indexOf(zakaznik), 1);
        noviZakaznici.splice(noviZakaznici.indexOf(zakaznik.id), 1);
      }
      vysledky.push({ radek, stav: "limit", kod: "import_limit",
        chyba: `Ve zkušebním režimu můžete mít uskladněno nejvýše ${limitSad} sad. `
          + "Napište nám na podporu a limit vám zvedneme." });
      continue;
    }

    await env.DB.prepare(
      "INSERT INTO pohyby (uzivatel_id, sada_id, typ, datum, poznamka) VALUES (?, ?, ?, ?, ?)"
    ).bind(servisId, sada.id, "prijem", prijem, "import").run();

    const ulozena = await env.DB.prepare(
      `${SADY_SELECT} WHERE s.uzivatel_id = ? AND s.id = ?`
    ).bind(servisId, sada.id).first();

    vysledky.push({ radek, stav: "ulozeno", kod, sada: ulozena, zakaznik_id: zakaznik.id,
      novy_zakaznik: novy });
  }

  return json({ radky: vysledky, nove_zakaznici: noviZakaznici });
}

// ------------------------------------------------------------------ vratit
async function vratit(context, telo) {
  const { env, data } = context;
  const sady = (Array.isArray(telo.sady) ? telo.sady : []).map(Number)
    .filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_VRACENI);
  const zakaznici = (Array.isArray(telo.zakaznici) ? telo.zakaznici : []).map(Number)
    .filter((n) => Number.isInteger(n) && n > 0).slice(0, MAX_VRACENI);
  const servisId = data.servis.id;
  const mez = ted() - DEN;

  // Každý dotaz nese účet z přihlášení: cizí čísla (účet B s čísly účtu A)
  // prostě nic nenajdou. Sada s objednávkou zůstává — objednávka by jinak
  // ztratila, která kola se mají připravit.
  const vraceneSady = [];
  for (const id of sady) {
    const sada = await env.DB.prepare(
      "SELECT id FROM sady WHERE uzivatel_id = ? AND id = ? AND stav = 'uskladneno' AND vytvoreno > ? " +
      "AND NOT EXISTS (SELECT 1 FROM objednavky o WHERE o.uzivatel_id = ? AND o.sada_id = sady.id)"
    ).bind(servisId, id, mez, servisId).first();
    if (!sada) continue;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM pohyby WHERE uzivatel_id = ? AND sada_id = ?").bind(servisId, id),
      env.DB.prepare("DELETE FROM sady WHERE uzivatel_id = ? AND id = ?").bind(servisId, id),
    ]);
    vraceneSady.push(id);
  }

  let vraceniZakaznici = 0;
  for (const id of zakaznici) {
    const smazano = await env.DB.prepare(
      "DELETE FROM zakaznici WHERE uzivatel_id = ? AND id = ? AND vytvoreno > ? " +
      "AND NOT EXISTS (SELECT 1 FROM sady s WHERE s.uzivatel_id = ? AND s.zakaznik_id = zakaznici.id) " +
      "AND NOT EXISTS (SELECT 1 FROM objednavky o WHERE o.uzivatel_id = ? AND o.zakaznik_id = zakaznici.id) " +
      "RETURNING id"
    ).bind(servisId, id, mez, servisId, servisId).first();
    if (smazano) vraceniZakaznici += 1;
  }

  // Stránka podle vracene_sady vrátí do návrhu jen sady, které opravdu
  // zmizely (sada s objednávkou zůstává ve skladu).
  return json({ stav: "vraceno", sady: vraceneSady.length, zakaznici: vraceniZakaznici,
    vracene_sady: vraceneSady });
}
