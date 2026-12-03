// Session middleware: resolve the cookie once, hand the user to every
// handler via context.data.uzivatel. Handlers stay one-purpose files.
//
// Since a shop can have more than one person, the user is not the same thing
// as the shop: context.data.servis says WHICH shop this request acts for and
// with what role. Handlers read servis.id for data and servis.role for
// permission; data.uzivatel stays the signed-in person (account e-mail,
// export, account deletion).

// The subscription is resolved here too, for the same reason: it belongs to
// the SHOP (data.servis), not to the person, so an invited mechanic is not
// locked out of a warehouse the správce has paid for.

import {
  hrubyLimit, json, nactiKontext, nactiUzivatele, ted, zeStejneStranky,
} from "../spolecne.js";
import { stavPredplatneho } from "../predplatne.js";
import { adresaKlienta, brzdaHlaseni, vLimitu, vyvoj } from "../ochrana.js";
import { KREDIT_MESIC, KREDIT_ZKUSEBNI } from "../ai.js";

// Public endpoints that write without a login: each request is a D1 write
// (and for the login link an e-mail from the firm's domain). Fenced HERE,
// in the product's own middleware, and not only in their handlers — the
// handlers are template files that a template refresh rewrites, and the
// fence must survive that. Only our own page may call them (Origin /
// Sec-Fetch-Site), and one address only so many times an hour.
// The login link is fenced only where e-mail really goes out: a development
// deployment hands the link back in the response (that is how the
// acceptance tests sign in, from a script without Origin) and sends nothing.
const VEREJNE_ZAPISY = {
  "/api/navsteva": { max: 20 },
  "/api/chyba-stranky": { max: 30 },
  "/api/prihlaseni": { max: 10, jenSEmaily: true },
};

// Every fence here and in the template's functions/api/_middleware.js
// compares the path exactly ("/api/prihlaseni"). Pages routes the same
// handler under variants of it — a trailing slash, possibly other letter
// case — and a variant would walk past every limit and the Origin check. So
// an /api/ path that is not written exactly as the handler's own is refused
// before anything else runs: the app never calls those, nobody loses
// anything, and the exact comparisons below stay true.
function nekanonickaCesta(request) {
  const cesta = new URL(request.url).pathname;
  if (!/^\/api(?:\/|$)/i.test(cesta)) return null;
  // Percent-encoding is one more spelling of the same path; no API path
  // of this product needs it.
  const kanonicka = cesta.replace(/\/{2,}/g, "/").replace(/\/+$/, "").toLowerCase();
  if (cesta === kanonicka && cesta.startsWith("/api/") && !cesta.includes("%")) return null;
  return json({ chyba: "Neznámá adresa." }, 404);
}

function branaVerejnychZapisu(context) {
  const { request, env } = context;
  if (request.method !== "POST") return null;
  const cesta = new URL(request.url).pathname;
  const pravidlo = VEREJNE_ZAPISY[cesta];
  if (!pravidlo) return null;
  if (pravidlo.jenSEmaily && !(env.RESEND_API_KEY && env.EMAIL_ODESILATEL)) return null;
  if (!zeStejneStranky(request)) {
    return json({ chyba: "Požadavek musí přijít ze stránky aplikace." }, 403);
  }
  if (!hrubyLimit(request, `brana${cesta}`, pravidlo.max, 3600)) {
    return json({ chyba: "Příliš mnoho požadavků. Zkuste to prosím za hodinu." }, 429);
  }
  return null;
}

// /api/ai-stav (modul AI, soubor modulu — neupravuje se): veřejný relay, který
// bez přihlášení přeposílá tělo do 60 kB na interní AI bránu. Podpis
// příkazu ověřuje až brána, takže každý nepodepsaný požadavek dřív stál
// volání Workeru, brány a ověření podpisu — bez jakéhokoli limitu
// (bezpečnostní recenze). Mini PC firmy volá jednou za hodinu. Limity tu
// jsou atomické v D1 (ochrana.vLimitu), ne počítadlo v paměti izolátu,
// které skript obejde novým spojením:
//   - z jedné adresy (IPv6 po /48) nejvýš AI_STAV_ADRESA za hodinu,
//   - za celý produkt nejvýš AI_STAV_HODINA za hodinu a AI_STAV_DEN za den
//     (strop pro skript z mnoha adres; mini PC potřebuje 24 denně),
//   - tělo nad 60 kB se odmítne už podle hlavičky, než se přečte.
// Podpis tu záměrně neověřujeme: formát podepsaného příkazu zná jen brána
// a modul, a jeho nápodoba by mohla zastavit hodinový příkaz celé firmě.
const AI_STAV_ADRESA = 6;
const AI_STAV_HODINA = 12;
const AI_STAV_DEN = 60;
const AI_STAV_MAX_B = 60000;

async function branaStavuAI(context) {
  const { request, env } = context;
  if (new URL(request.url).pathname !== "/api/ai-stav") return null;
  if (request.method !== "POST") return null; // jiné metody odmítne Pages samo (405)
  const delka = Number(request.headers.get("Content-Length") || 0);
  if (delka > AI_STAV_MAX_B) return json({}, 413);
  const moc = () => json({}, 429, { "Retry-After": "3600" });
  if (!(await vLimitu(env, "ai_stav_ip", adresaKlienta(request, env), AI_STAV_ADRESA, 3600))) return moc();
  if (!(await vLimitu(env, "ai_stav", "vse", AI_STAV_HODINA, 3600))
      || !(await vLimitu(env, "ai_stav_den", "vse", AI_STAV_DEN, 86400))) {
    return moc();
  }
  return null;
}

// A counted visit also counts its source: the template's middleware writes
// one row of zdroje_navstev per (day, utm_source, utm_campaign) taken from
// the Referer — a header any script sets to anything. Unbounded, random
// labels would grow the table and bury the real sources. So at most
// ZDROJU_ZA_DEN different sources a day; a new one above that is counted
// as "jine", the same cap /api/chyba-stranky has. The label is cut exactly
// as the template cuts it, so "known" means the row it would write.
const ZDROJU_ZA_DEN = 200;

function stitekZdroje(hodnota) {
  const s = String(hodnota || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-").slice(0, 40);
  return s.replace(/^-|-$/g, "");
}

async function navstevaSeZdrojem(context) {
  const { request, env } = context;
  if (request.method !== "POST" || new URL(request.url).pathname !== "/api/navsteva") return null;
  try {
    const parametry = new URL(request.headers.get("Referer") || "").searchParams;
    const zdroj = stitekZdroje(parametry.get("utm_source"));
    if (!zdroj) return null;
    const kampan = stitekZdroje(parametry.get("utm_campaign"));
    const radek = await env.DB.prepare(
      "SELECT COUNT(*) AS n, COALESCE(SUM(zdroj = ? AND kampan = ?), 0) AS tento " +
      "FROM zdroje_navstev WHERE den = ?"
    ).bind(zdroj, kampan, new Date().toISOString().slice(0, 10)).first();
    if (!radek || radek.tento || radek.n < ZDROJU_ZA_DEN) return null;
    const hlavicky = new Headers(request.headers);
    hlavicky.set("Referer", `${new URL(request.url).origin}/?utm_source=jine`);
    return new Request(request, { headers: hlavicky });
  } catch {
    return null; // no Referer to read, or no table yet: nothing gets written either
  }
}

// The template's functions/api/_middleware.js refuses an invoice order
// (POST /api/objednavka) from outside Czechia by the connection's country,
// and lets a request WITHOUT a country through ("a local run"). But
// `wrangler pages dev` fills request.cf from the machine's real connection,
// and the CI runner is not in Czechia: the approved acceptance scenario of
// the invoice order got 422 (build 16, 16. 11. 2026). A fix in the
// template's file does not survive — the template is refreshed before every
// check — so here, in the product's own middleware that runs first: in
// development mode only (VYVOJ=ano: local runs and previews with their own
// database, never production) the order goes on without the country, as
// the template's comment meant. Production keeps the rule unchanged.
function objednavkaVeVyvoji(context) {
  const { request, env } = context;
  if (!vyvoj(env) || request.method !== "POST" || new URL(request.url).pathname !== "/api/objednavka") {
    return null;
  }
  return new Request(request, { cf: {} });
}

// ---------------------------------------------------------------------------
// Pomocník AI (build 23, bezpečnostní recenze). Modul AI (ai.js,
// functions/api/ai/*) je soubor modulu, který stavba obnoví — jeho handlery
// se v produktu neupravují. Pojistky proto stojí TADY, v produktovém
// middlewaru, který běží před nimi a obnovu šablony přežije (stejně jako
// brána veřejných zápisů nahoře):
//
//  1. Zapnout, potvrdit upozornění a žádat o návrh smí jen správce účtu —
//     majitel provozovny (data.servis.vlastni), jak říká zpracovatelská
//     smlouva („Zapne-li ho správce (administrátor účtu)“). Pozvaný
//     mechanik, kolega jen pro čtení ani pozvaný správce data zákazníků
//     servisu k AI neposílají. Modul počítá kredit za osobu; když AI smí
//     jen majitel, je osoba totéž co provozovna a limit z podmínek platí
//     za provozovnu.
//  2. Kredit se rezervuje atomicky PŘED voláním brány: jeden příkaz
//     INSERT … SELECT … WHERE (použito + rozpracováno) < limit, D1 zápisy
//     neprolne. Modul kredit zapisuje až po odpovědi brány, takže souběžné
//     požadavky dřív viděly stejný stav a každý zavolal placený model.
//     Období kreditu se řídí PŘEDPLATNÝM (zaplacený měsíc od plati_do,
//     celé zkušební období, v ochranné lhůtě nejvýš kredit zkušebního
//     období), ne kalendářním datem — viz narokNaKredit. Bez nároku se
//     návrh odmítne hned tady (402), k modulu nedojde.
//     Použité i rozpracované návrhy vede tenhle middleware ve vlastních
//     řádcích ai_kredity (u|…, r|…|blok), modul je nečte. Rezervace je po
//     desetiminutových blocích, takže ztracená se sama uvolní nejpozději
//     za dvacet minut.
//  3. Tempo: nejvýš AI_ZA_MINUTU návrhů za minutu na účet (převod 300
//     řádků je osm volání po sobě).
//  4. Hlášení návrhu (/api/ai/nahlasit) zakládá hlášení a šifrovaný issue
//     ve veřejném repu — stejné atomické limity jako /api/hlaseni (na účet,
//     za produkt za hodinu a za den, společná brzda hlášení), jen se zapnutým
//     pomocníkem, a ukázkové účty (kdokoli si je založí) mají jen malý
//     společný strop jako v šabloně.
const UKAZKOVY_UCET = "@ukazka.invalid";
const AI_ZA_MINUTU = 12;
const AI_REZERVACE_S = 600;
const HLASENI_UCET_HODINA = 5;
const HLASENI_HODINA = 30;
const HLASENI_DEN = 200;
const HLASENI_UKAZKA = 20;

function spravceUctu(data) {
  return Boolean(data.uzivatel && data.servis && data.servis.vlastni === true
    && data.servis.id === data.uzivatel.id);
}

// Odpověď ve tvaru modulu ({ok: false, kod}): web/ai.js z kódu sám ukáže
// větu v jazyce stránky.
function odmitnutiAI(kod, status, hlavicky) {
  return json({ ok: false, kod }, status, hlavicky);
}

async function brzdaHlaseniAI(context) {
  const { env, data } = context;
  const moc = () => odmitnutiAI("tempo", 429, { "Retry-After": "3600" });
  if (String(data.uzivatel.email || "").toLowerCase().endsWith(UKAZKOVY_UCET)) {
    return (await vLimitu(env, "hlaseni_ukazka", "vse", HLASENI_UKAZKA, 3600)) ? null : moc();
  }
  const ucet = await env.DB.prepare(
    "SELECT zapnuto FROM ai_ucty WHERE uzivatel_id = ?"
  ).bind(data.uzivatel.id).first();
  if (!ucet || !ucet.zapnuto) return odmitnutiAI("vypnuto", 409);
  // Pořadí jako v hlaseni.js: nejdřív vlastní počítadlo účtu, pak
  // produktové, aby odmítnutý účet neutratil rozpočet ostatních.
  if (!(await vLimitu(env, "hlaseni_ucet", String(data.uzivatel.id), HLASENI_UCET_HODINA, 3600))) return moc();
  if (!(await vLimitu(env, "hlaseni", "vse", HLASENI_HODINA, 3600))
      || !(await vLimitu(env, "hlaseni_den", "vse", HLASENI_DEN, 86400))
      || !(await brzdaHlaseni(env))) {
    return moc();
  }
  return null;
}

// Vrací odpověď, když se požadavek zastaví, jinak null (pokračuje se).
async function branaPomocnikaAI(context) {
  const { request, env, data } = context;
  if (request.method !== "POST" || !data.uzivatel) return null; // bez přihlášení odpoví handler 401
  const cesta = new URL(request.url).pathname;
  if (cesta === "/api/ai/nahlasit") return brzdaHlaseniAI(context);
  if (cesta !== "/api/ai/nastaveni" && cesta !== "/api/ai/navrh") return null;
  if (!spravceUctu(data)) return odmitnutiAI("vypnuto", 403);
  if (cesta === "/api/ai/navrh"
      && !(await vLimitu(env, "ai_navrh_minuta", String(data.uzivatel.id), AI_ZA_MINUTU, 60))) {
    return odmitnutiAI("tempo", 429, { "Retry-After": "60" });
  }
  return null;
}

// Období kreditu podle PŘEDPLATNÉHO, ne podle data (výhrada majitele):
//  - zaplaceno: měsíce zaplaceného období počítané od jeho konce
//    (plati_do). Měsíční platba v Google Play i roční faktura tak dají
//    200 návrhů na každý zaplacený měsíc, ať začíná kterýkoli den;
//    kalendářní měsíc dřív dal servisu, který platí od 20., nový kredit už
//    1. — dvakrát za jednu platbu. Každé nové zaplacené období (posunuté
//    plati_do) začíná s novým kreditem;
//  - zkušební období: jeden kredit na celé zkušební období (do zkusebni_do).
//  - ochranná lhůta (recenze): šablona (functions/api/_middleware.js,
//    ochrannaLhuta) přepíše „vyprselo“ na „aktivni“ až PO tomto
//    middlewaru, kdo objednal obnovu před koncem období — modul pak vidí
//    plný kredit, i když nic zaplaceno není. Proto se lhůta vyhodnotí už
//    tady, nad stavem, který produkt spočítal sám (predplatne.js), a nad
//    objednávkami předplatného produktu: v lhůtě nejvýš kredit zkušebního
//    období, nikdy plný kredit bez zaplaceného plati_do.
// null = žádný nárok: návrh se odmítne hned tady (kod predplatne, 402),
// ne až v modulu — ten by viděl stav po úpravě šablony.
const MESIC_S = 30 * 24 * 3600;
const OCHRANNA_LHUTA_S = 17 * 24 * 3600; // jako OCHRANNA_LHUTA_DNI v šabloně

async function narokNaKredit(env, data) {
  const p = data.predplatne;
  if (!p) return null;
  const nyni = ted();
  if (p.stav === "aktivni" && Number(p.plati_do) > nyni) {
    const zbyvaMesicu = Math.max(1, Math.ceil((Number(p.plati_do) - nyni) / MESIC_S));
    return { limit: KREDIT_MESIC, obdobi: `p|${p.plati_do}|${zbyvaMesicu}` };
  }
  if (p.stav === "zkusebni" && Number(p.zkusebni_do) > nyni) {
    return { limit: KREDIT_ZKUSEBNI, obdobi: `z|${p.zkusebni_do}` };
  }
  const konecObdobi = Number(p.plati_do) || Number(p.zkusebni_do) || 0;
  if (p.stav !== "vyprselo" || !konecObdobi) return null;
  const radek = await env.DB.prepare(
    "SELECT MAX(vytvoreno) AS kdy FROM objednavky_predplatneho WHERE uzivatel_id = ? " +
    "AND stav IN ('nova', 'fakturovana') AND vytvoreno <= ?"
  ).bind(data.uzivatel.id, konecObdobi).first();
  const kdy = Number(radek && radek.kdy);
  if (!kdy || kdy + OCHRANNA_LHUTA_S <= nyni) return null;
  return { limit: KREDIT_ZKUSEBNI, obdobi: `g|${kdy}` };
}

// Návrh s atomicky rezervovaným kreditem (bod 2 nahoře). Dva druhy řádků
// v ai_kredity, oba jen tohoto účtu:
//   u|<období>               — použité návrhy v období předplatného
//   r|<období>|<blok 10 min> — rozpracované (rezervované, brána ještě běží)
// Rezervace projde, jen když použité + rozpracované < limit; po úspěšné
// odpovědi se rezervace přepíše na použitý návrh, po neúspěchu se vrátí.
// Ztracená rezervace (pád procesu) se uvolní nejpozději za 20 minut.
// Modul si vedle toho počítá svůj kalendářní měsíc (ai.js) a odmítne i on —
// to je jeho strop navíc, ne náš počet.
async function navrhSRezervaci(context) {
  const { env, data } = context;
  const narok = await narokNaKredit(env, data);
  if (!narok) return odmitnutiAI("predplatne", 402);
  const { limit, obdobi } = narok;
  const pouzito = `u|${obdobi}`;
  const blok = Math.floor(ted() / AI_REZERVACE_S);
  const rezervace = `r|${obdobi}|${blok}`;
  const predchozi = `r|${obdobi}|${blok - 1}`;
  const uid = data.uzivatel.id;
  const radek = await env.DB.prepare(
    "INSERT INTO ai_kredity (uzivatel_id, obdobi, pocet) " +
    "SELECT ?, ?, 1 WHERE (SELECT COALESCE(SUM(pocet), 0) FROM ai_kredity " +
    "WHERE uzivatel_id = ? AND obdobi IN (?, ?, ?)) < ? " +
    "ON CONFLICT(uzivatel_id, obdobi) DO UPDATE SET pocet = pocet + 1 RETURNING pocet"
  ).bind(uid, rezervace, uid, pouzito, rezervace, predchozi, limit).first();
  if (!radek) return odmitnutiAI("kredit", 429);
  let odpoved = null;
  try {
    odpoved = await context.next();
    return odpoved;
  } finally {
    // Nejdřív zapsat použitý návrh, pak uvolnit rezervaci: mezi oběma
    // kroky se návrh krátce počítá dvakrát, nikdy ani jednou.
    if (odpoved && odpoved.ok) {
      await env.DB.prepare(
        "INSERT INTO ai_kredity (uzivatel_id, obdobi, pocet) VALUES (?, ?, 1) " +
        "ON CONFLICT(uzivatel_id, obdobi) DO UPDATE SET pocet = pocet + 1"
      ).bind(uid, pouzito).run();
    }
    await env.DB.prepare(
      "UPDATE ai_kredity SET pocet = pocet - 1 WHERE uzivatel_id = ? AND obdobi = ? AND pocet > 0"
    ).bind(uid, rezervace).run();
    // Úklid: prázdné a staré rezervace a použité návrhy minulých období —
    // tabulka drží jen aktuální období účtu (recenze).
    await env.DB.prepare(
      "DELETE FROM ai_kredity WHERE uzivatel_id = ? AND (" +
      "(obdobi LIKE 'r|%' AND (pocet <= 0 OR obdobi NOT IN (?, ?))) " +
      "OR (obdobi LIKE 'u|%' AND obdobi != ?))"
    ).bind(uid, rezervace, predchozi, pouzito).run();
  }
}

export async function onRequest(context) {
  const jinak = nekanonickaCesta(context.request);
  if (jinak) return jinak;
  const zastaveno = branaVerejnychZapisu(context) || (await branaStavuAI(context));
  if (zastaveno) return zastaveno;
  context.data.uzivatel = await nactiUzivatele(context.request, context.env);
  context.data.servis = await nactiKontext(context.env, context.data.uzivatel);
  context.data.predplatne = await stavPredplatneho(context.env, context.data.servis);
  const ai = await branaPomocnikaAI(context);
  if (ai) return ai;
  if (context.data.uzivatel && context.request.method === "POST"
      && new URL(context.request.url).pathname === "/api/ai/navrh") {
    return navrhSRezervaci(context);
  }
  const upraveny = (await navstevaSeZdrojem(context)) || objednavkaVeVyvoji(context);
  return upraveny ? context.next(upraveny) : context.next();
}
