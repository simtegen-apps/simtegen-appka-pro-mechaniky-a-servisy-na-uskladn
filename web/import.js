// Pneusklad — Převést seznam (build 23).
//
// Servis vloží starou tabulku nebo seznam (buňky z Excelu, CSV, volný text)
// a aplikace ho rozdělí do polí sady. Postup:
//   1. rozdelBezAI — vždy, deterministicky, tady v prohlížeči: oddělovač,
//      hlavička tabulky, vzory (rozměr, telefon, SPZ, kusy, sezóna, značka,
//      místo). Nic se nikam neposílá.
//   2. rozdelAI — jen řádky, kterým rozdělení nerozumělo (chybí jméno nebo
//      rozměr), jen když si zákazník pomocníka AI zapnul a volbu nechal
//      zaškrtnutou. Telefony a e-maily se před odesláním nahradí značkami
//      ⟨T1⟩ / ⟨E1⟩ a vrátí se až tady (AI.md bod 8). Výstup se ověří znovu
//      deterministicky — schéma brány hlídá tvar, ne význam.
//   3. Návrh ke kontrole: zákazník opraví, odškrtne a uloží
//      (/api/import-sad). Převod jde vrátit a štítky se vytisknou najednou.
//
// Klasický skript s defer: sdílí globální rozsah s pneusklad.js ($, stav,
// api, jdi, ukaz, tiskni, zprava, hlaska, otevriPredplatne, nactiSklad).
// Vlastní jména drží uvnitř obalu; ven jdou jen importObnov a nactiAiUctu,
// které volá nactiHlavni v pneusklad.js. Hodnoty z textu i z návrhu AI jdou
// do stránky výhradně přes textContent / value.
"use strict";
(function () {
  const MAX_RADKU = 500;
  const MAX_AI_RADKU = 300;
  const AI_DAVKA = 40;
  const ULOZ_DAVKA = 50;
  const POUZITI = "import_sad";
  const TYPY = ["zimni", "letni", "celorocni"];
  // Stejné délky jako server (functions/api/import-sad.js, sady.js).
  const LIMITY = {
    jmeno: 80, telefon: 30, email: 120, spz: 15, vozidlo: 60, rozmer: 30,
    znacka: 60, pozice: 40, poznamka: 300,
  };

  const imp = {
    krok: 1,
    hlavicka: null,
    radky: [],
    ulozene: [],
    noviZakaznici: [],
    // Sezónu za řádky bez ní volí zákazník chipem „Kde chybí sezóna“ —
    // aplikace ji nehádá (recenze: seznam převedený v jiné sezóně by ji
    // potichu dostal špatně).
    hromadnaSezona: "",
    ai: null,
    bezi: false,
    aiBezi: false,
    ulozitPoKontrole: false,
    zruseno: false,
    zbyva: null,
    citac: 0,
  };

  // ---------------------------------------------------------------- pomůcky
  function prvek(znacka, trida, text) {
    const e = document.createElement(znacka);
    if (trida) e.className = trida;
    if (text != null) e.textContent = String(text);
    return e;
  }

  function vyprazdni(e) {
    while (e.firstChild) e.removeChild(e.firstChild);
  }

  function kostra(kontejner) {
    vyprazdni(kontejner);
    for (let i = 0; i < 3; i += 1) kontejner.appendChild(prvek("div", "kostra nizka"));
  }

  // Malá písmena bez diakritiky, ZNAK ZA ZNAK — pozice shody v převedeném
  // textu platí i v původním, takže se z něj dá vyříznout.
  const BEZ_HACKU = { á: "a", ä: "a", ą: "a", č: "c", ć: "c", ď: "d", é: "e", ě: "e", ę: "e",
    í: "i", ĺ: "l", ľ: "l", ł: "l", ň: "n", ń: "n", ó: "o", ô: "o", ö: "o", ř: "r", ŕ: "r",
    š: "s", ś: "s", ť: "t", ú: "u", ů: "u", ü: "u", ý: "y", ž: "z", ź: "z", ż: "z" };
  function ascii(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[^\x00-\x7f]/g, (z) => BEZ_HACKU[z] || z);
  }

  function orez(hodnota, pole) {
    return String(hodnota == null ? "" : hodnota).replace(/[\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ").trim().slice(0, LIMITY[pole] || 120);
  }

  // ------------------------------------------------------- vzory oboru
  const RE_ROZMER = /(\d{3})\s*[\/\s]\s*(\d{2})\s*(z?r)\s*(\d{2}(?:[.,]5)?)(\s?c(?![a-z]))?/i;
  const RE_ROZMER_PRESNE = /^\d{3}\/\d{2} Z?R\d{2}(?:[.,]5)?C?$/;
  // „602 111 222“, „602-111-222“ i „+420602111222“ (předvolba bez mezery).
  const RE_TELEFON = /(?:(?:\+|00)\s?\d{3}[\s-]?|\b)\d{3}[\s-]?\d{3}[\s-]?\d{3}\b/;
  const RE_TELEFON_G = new RegExp(RE_TELEFON.source, "g");
  const RE_EMAIL = /[^\s@,;<>"|]+@[^\s@,;<>"|]+\.[a-z]{2,}/i;
  const RE_EMAIL_G = new RegExp(RE_EMAIL.source, "gi");
  const RE_SPZ = /\b[1-9][a-z][a-z0-9]\s?\d{4}\b/;
  const RE_KUSY = [
    /\b([1-8])\s*(?:ks|kusy|kusu|kus|pcs|pc|x)(?![a-z])/,
    /(?:^|[\s,;(|])(?:x|×)\s*([1-8])\b/,
    /\b([1-8])\s*×/,
  ];
  const RE_ZIMNI = /\b(?:zim\w*|winter\w*|m\+s|3pmsf|snih\w*)/;
  const RE_CELOROCNI = /\b(?:celoro\w*|celorok\w*|all[\s-]?seasons?|allwetter|4\s?s(?:easons?)?)\b/;
  const RE_LETNI = /\b(?:letn\w*|leto|summer\w*)/;
  const RE_POZICE = /\b(?:regal|misto|pozice|pos\.?|police|rack|spot|shelf)\s*[:.]?\s*[a-z0-9][a-z0-9\-\/.]{0,11}/;
  const RE_KOD_MISTA = /^[a-z]{1,2}-?\d{1,2}(?:[-\/]\d{1,3})?$/i;
  const DALSI_ZNACKY = ["GT Radial", "Nankang", "Petlas", "Debica", "BFGoodrich", "Kenda", "Linglong",
    "Sailun", "Triangle", "Westlake", "Viking", "Esa-Tecar", "Rotalla", "Imperial"];

  // „Vyzkoušet na ukázce“: vymyšlený seznam deseti sad, jak ho servis
  // zkopíruje z Excelu (tabulátory a hlavička), s jedním řádkem dopsaným
  // volným textem. Poslední řádek má rozměr zapsaný bez „R“ („195/65 15“):
  // aplikace ho sama nepřečte, řádek je „k doplnění“ a správný rozměr
  // zákazník opíše ze zdrojového řádku v panelu Upravit sadu (persony:
  // „rozměr jsem neměl, takže jsem ho nedoplnil“). Žádné skutečné osoby;
  // jména se nepřekládají, hlavička, sezóny a slova ano.
  const UKAZKA = {
    cs: [
      "Zákazník\tTelefon\tSPZ\tRozměr\tKs\tSezóna\tZnačka\tMísto",
      "Vlasta Kroupová\t602 410 118\t4AC 2210\t205/55 R16\t4\tzimní\tNokian WR Snowproof\tC1-01",
      "Radim Holub\t731 225 904\t2BE 7781\t225/45r17\t4\tzimní\tMichelin Alpin 6\tC1-02",
      "Hana Pokorná\t\t6T4 3302\t195/65 R15\t4\tletní\tBarum Bravuris 5\tC1-03",
      "Ondra Sýkora\t605 778 120\t\t215/60 R16 C\t4\tzimní\tContinental VanContact\tC2-01",
      "Karel Vondra\t608 114 532\t1AK 4410\t205/60 R16\t4\tzimní\tGoodyear UltraGrip 9\tC2-02",
      "Lucie Hrubá\t\t3SE 0921\t185/60 R15\t4\tletní\tHankook Kinergy\tC2-03",
      "Milan Kopal\t774 302 615\t5A2 7713\t225/50 R17\t4\tcelorok\tVredestein Quatrac\tC3-01",
      "Eva Dlouhá\t721 640 088\t2BC 5519\t175/65 R14\t4\tzimní\tSava Eskimo\tC3-02",
      "Petr Malý, 185/65 R15 letní 4 ks Kleber, regál C3-03",
      "Jitka Bendová, 604 991 220, zimní 4 ks, regál C3-04, rozměr ze starého štítku: 195/65 15",
    ],
    en: [
      "Customer\tPhone\tPlate\tSize\tPcs\tSeason\tBrand\tSpot",
      "Vlasta Kroupová\t602 410 118\t4AC 2210\t205/55 R16\t4\twinter\tNokian WR Snowproof\tC1-01",
      "Radim Holub\t731 225 904\t2BE 7781\t225/45r17\t4\twinter\tMichelin Alpin 6\tC1-02",
      "Hana Pokorná\t\t6T4 3302\t195/65 R15\t4\tsummer\tBarum Bravuris 5\tC1-03",
      "Ondra Sýkora\t605 778 120\t\t215/60 R16 C\t4\twinter\tContinental VanContact\tC2-01",
      "Karel Vondra\t608 114 532\t1AK 4410\t205/60 R16\t4\twinter\tGoodyear UltraGrip 9\tC2-02",
      "Lucie Hrubá\t\t3SE 0921\t185/60 R15\t4\tsummer\tHankook Kinergy\tC2-03",
      "Milan Kopal\t774 302 615\t5A2 7713\t225/50 R17\t4\tall season\tVredestein Quatrac\tC3-01",
      "Eva Dlouhá\t721 640 088\t2BC 5519\t175/65 R14\t4\twinter\tSava Eskimo\tC3-02",
      "Petr Malý, 185/65 R15 summer 4 pcs Kleber, rack C3-03",
      "Jitka Bendová, 604 991 220, winter 4 pcs, rack C3-04, size from the old label: 195/65 15",
    ],
  };

  function znacky() {
    const zaklad = typeof ZNACKY !== "undefined" ? ZNACKY : [];
    return zaklad.concat(DALSI_ZNACKY.filter((z) => !zaklad.includes(z)));
  }

  // „205/55r16“ → „205/55 R16“ — stejný tvar jako průvodce Nová sada.
  function normalizujRozmer(text) {
    const m = String(text || "").match(RE_ROZMER);
    if (!m) return orez(text, "rozmer").toUpperCase();
    return `${m[1]}/${m[2]} ${m[3].toUpperCase()}${m[4]}${m[5] ? "C" : ""}`;
  }

  function jeRozmer(text) {
    return RE_ROZMER_PRESNE.test(String(text || ""));
  }

  function typZTextu(text) {
    const a = ascii(text);
    if (RE_CELOROCNI.test(a)) return "celorocni";
    if (RE_ZIMNI.test(a)) return "zimni";
    if (RE_LETNI.test(a)) return "letni";
    return "";
  }

  function pocetZTextu(text) {
    const m = String(text || "").match(/[1-8]/);
    return m ? Number(m[0]) : null;
  }

  // -------------------------------------------------- rozdělení bez AI
  const HLAVICKA = [
    ["spz", ["spz", "rz", "registr", "plate", "licen"]],
    ["telefon", ["tel", "mobil", "phone"]],
    ["email", ["e-mail", "email", "mail"]],
    ["typ", ["sezon", "typ", "season", "druh"]],
    ["rozmer", ["rozmer", "size", "dimenz", "pneu", "tyre", "tire"]],
    ["pocet", ["ks", "pocet", "kus", "qty", "pcs", "count", "quant", "mnozstvi"]],
    ["znacka", ["znack", "vyrob", "brand", "dezen", "vzorek", "tread", "model", "make"]],
    ["pozice", ["misto", "regal", "pozic", "polic", "rack", "spot", "shelf", "umist", "lokac", "location"]],
    ["poznamka", ["pozn", "note", "koment", "comment"]],
    ["kod", ["kod", "cislo", "code", "stitek", "label", "id"]],
    ["vozidlo", ["auto", "vozid", "car", "vehicle"]],
    ["jmeno", ["jmeno", "zakaz", "prijmeni", "majitel", "name", "customer", "klient", "client", "owner"]],
  ];

  function poleHlavicky(bunka) {
    const a = ascii(bunka).replace(/[^a-z0-9 +-]/g, " ").trim();
    if (!a || a.length > 30) return null;
    for (const [pole, slova] of HLAVICKA) {
      if (slova.some((s) => a === s || a.startsWith(s))) return pole;
    }
    return null;
  }

  function bunky(radek, oddelovac) {
    const vysledek = [];
    let bunka = "";
    let uvnitr = false;
    for (let i = 0; i < radek.length; i += 1) {
      const z = radek[i];
      if (uvnitr) {
        if (z === "\"" && radek[i + 1] === "\"") { bunka += "\""; i += 1; }
        else if (z === "\"") uvnitr = false;
        else bunka += z;
      } else if (z === "\"" && !bunka.trim()) {
        uvnitr = true;
      } else if (z === oddelovac) {
        vysledek.push(bunka.trim());
        bunka = "";
      } else {
        bunka += z;
      }
    }
    vysledek.push(bunka.trim());
    return vysledek;
  }

  function oddelovac(radky) {
    const vzorek = radky.slice(0, 20);
    const podil = (test) => vzorek.filter(test).length / vzorek.length;
    if (podil((r) => r.includes("\t")) >= 0.6) return "\t";
    if (podil((r) => r.includes(";")) >= 0.6) return ";";
    if (podil((r) => (r.match(/,/g) || []).length >= 2) >= 0.6) return ",";
    return null;
  }

  function novyRadek(cislo, zdroj) {
    imp.citac += 1;
    return {
      id: imp.citac, radek: cislo, zdroj, jmeno: "", telefon: "", email: "", spz: "", vozidlo: "",
      rozmer: "", pocet_kusu: null, typ: "", typZHromadne: false, znacka: "", pozice: "",
      poznamka: "", zaplaceno: $("imp-zaplaceno").checked, vybran: false, problem: null,
      duplicita: false, limit: false, chybaServeru: null, ai: null, upraveno: false,
    };
  }

  function pridejPoznamku(r, text) {
    const t = orez(text, "poznamka");
    if (t) r.poznamka = orez(r.poznamka ? `${r.poznamka}, ${t}` : t, "poznamka");
  }

  // Vyřízne shodu z textu (t.s) a vrátí ji v původní podobě. Na místě
  // shody zůstane oddělovač, takže zbytek se dál dělí na kousky.
  function vezmi(t, re) {
    const m = re.exec(ascii(t.s));
    if (!m) return null;
    const puvodni = t.s.slice(m.index, m.index + m[0].length);
    t.s = `${t.s.slice(0, m.index)} | ${t.s.slice(m.index + m[0].length)}`;
    return puvodni;
  }

  // Volný text (nebo buňky spojené „|“): vyplní jen pole, která jsou zatím
  // prázdná. Pořadí je úmyslné — kusy před SPZ („4ks 2023“ není značka auta).
  function vytez(text, r) {
    const t = { s: String(text || "") };
    let nalez;
    if (!r.email && (nalez = vezmi(t, RE_EMAIL))) r.email = orez(nalez, "email");
    if (!r.telefon && (nalez = vezmi(t, RE_TELEFON))) r.telefon = orez(nalez, "telefon");
    if (!r.rozmer && (nalez = vezmi(t, RE_ROZMER))) r.rozmer = normalizujRozmer(nalez);
    if (r.pocet_kusu == null) {
      for (const re of RE_KUSY) {
        if ((nalez = vezmi(t, re))) { r.pocet_kusu = pocetZTextu(nalez); break; }
      }
    }
    if (!r.spz && (nalez = vezmi(t, RE_SPZ))) r.spz = orez(nalez, "spz").toUpperCase();
    if (!r.typ) {
      for (const re of [RE_CELOROCNI, RE_ZIMNI, RE_LETNI]) {
        if ((nalez = vezmi(t, re))) { r.typ = typZTextu(nalez); break; }
      }
    }
    if (!r.pozice && (nalez = vezmi(t, RE_POZICE))) {
      r.pozice = orez(nalez.replace(/^\S+\s*[:.]?\s*/, ""), "pozice").toUpperCase();
    }
    if (!r.znacka) {
      const a = ascii(t.s);
      for (const z of znacky()) {
        const vzor = ascii(z).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const m = new RegExp(`(^|[^a-z])(${vzor})(?![a-z])`).exec(a);
        if (!m) continue;
        const od = m.index + m[1].length;
        const zbytek = t.s.slice(od);
        const konec = zbytek.search(/[|,;–—]/);
        const kus = (konec < 0 ? zbytek : zbytek.slice(0, konec)).trim().split(/\s+/).slice(0, 3).join(" ");
        r.znacka = orez(kus, "znacka");
        t.s = `${t.s.slice(0, od)} | ${t.s.slice(od + (konec < 0 ? zbytek.length : konec))}`;
        break;
      }
    }
    const kusy = t.s.split(/[|,;–—\t]| - /).map((k) => k.trim()).filter((k) => /[\p{L}\d]/u.test(k));
    if (kusy.length) kusy[0] = kusy[0].replace(/^\d{1,4}\s*[.):]\s*/, "").trim();
    const zbytek = [];
    for (const kus of kusy) {
      if (!kus) continue;
      if (!r.pozice && RE_KOD_MISTA.test(kus)) { r.pozice = kus.toUpperCase(); continue; }
      if (r.pocet_kusu == null && /^[1-8]$/.test(kus)) { r.pocet_kusu = Number(kus); continue; }
      if (!r.jmeno && /\p{L}/u.test(kus) && kus.split(/\s+/).length <= 5) { r.jmeno = orez(kus, "jmeno"); continue; }
      zbytek.push(kus);
    }
    if (zbytek.length) pridejPoznamku(r, zbytek.join(", "));
  }

  function rozdelBezAI(text) {
    // trim() odstraní i značku BOM na začátku souboru z Excelu.
    const radky = String(text || "").split(/\r\n|\n|\r/)
      .map((obsah, i) => ({ cislo: i + 1, obsah: obsah.trim() }))
      .filter((r) => r.obsah);
    if (!radky.length) return { hlavicka: null, radky: [], moc: false };
    const delic = oddelovac(radky.map((r) => r.obsah));

    // Hlavička: aspoň dvě buňky poznané jako názvy polí a žádný rozměr.
    let sloupce = null;
    let hlavicka = null;
    if (delic) {
      const prvni = bunky(radky[0].obsah, delic);
      const pole = prvni.map(poleHlavicky);
      const poznana = new Set(pole.filter(Boolean));
      if (poznana.size >= 2 && !RE_ROZMER.test(radky[0].obsah)) {
        sloupce = pole;
        hlavicka = radky.shift().obsah;
      }
    }
    if (radky.length > MAX_RADKU) return { hlavicka, radky: [], moc: true };

    const vysledek = radky.map(({ cislo, obsah }) => {
      const r = novyRadek(cislo, obsah);
      if (!delic) {
        vytez(obsah.replace(/\s{2,}/g, " | "), r);
        return r;
      }
      const casti = bunky(obsah, delic);
      // Řádek bez oddělovače uprostřed tabulky (dopsaný rukou): volný text.
      if (casti.filter(Boolean).length <= 1) {
        vytez(obsah, r);
        return r;
      }
      if (!sloupce) {
        vytez(casti.filter(Boolean).join(" | "), r);
        return r;
      }
      const nezarazene = [];
      casti.forEach((bunka, i) => {
        if (!bunka) return;
        const pole = sloupce[i];
        if (pole === "jmeno") r.jmeno = orez(bunka, "jmeno");
        else if (pole === "telefon") r.telefon = orez(bunka, "telefon");
        else if (pole === "email") r.email = orez(bunka, "email");
        else if (pole === "spz") r.spz = orez(bunka, "spz").toUpperCase();
        else if (pole === "rozmer") r.rozmer = normalizujRozmer(bunka);
        else if (pole === "pocet") r.pocet_kusu = pocetZTextu(bunka);
        else if (pole === "typ") r.typ = typZTextu(bunka);
        else if (pole === "znacka") r.znacka = orez(r.znacka ? `${r.znacka} ${bunka}` : bunka, "znacka");
        else if (pole === "pozice") r.pozice = orez(bunka, "pozice").toUpperCase();
        else if (pole === "poznamka") pridejPoznamku(r, bunka);
        else if (pole === "kod") pridejPoznamku(r, SimteGen.t("import.puvodni_stitek", { kod: bunka }));
        else if (pole === "vozidlo") r.vozidlo = orez(bunka, "vozidlo");
        else nezarazene.push(bunka);
      });
      if (nezarazene.length) vytez(nezarazene.join(" | "), r);
      return r;
    });
    return { hlavicka, radky: vysledek, moc: false };
  }

  function rozdeleny(r) {
    return !!r.jmeno && jeRozmer(r.rozmer);
  }

  // --------------------------------------------------- rozdělení s AI
  // Návrh smí žádat jen správce účtu (majitel provozovny) — server to
  // vynucuje v functions/_middleware.js, tady se jen nic zbytečně neposílá.
  function aiPouzitelne() {
    return !!(window.SimteGen && SimteGen.ai && imp.ai && imp.ai.dostupne && imp.ai.zapnuto
      && document.body.classList.contains("vlastnik"));
  }

  async function rozdelAI(radky, hlavicka, prubeh) {
    const cile = radky.slice(0, MAX_AI_RADKU);
    const mapa = {};
    let telefonu = 0;
    let emailu = 0;
    const maskuj = (s) => String(s || "")
      .replace(RE_EMAIL_G, (x) => { emailu += 1; const k = `⟨E${emailu}⟩`; mapa[k] = x; return k; })
      .replace(RE_TELEFON_G, (x) => { telefonu += 1; const k = `⟨T${telefonu}⟩`; mapa[k] = x.trim(); return k; });
    const odmaskuj = (s) => String(s).replace(/⟨[TE]\d+⟩/g, (k) => mapa[k] || "");
    const text = (v, pole) => (typeof v === "string" ? orez(odmaskuj(v), pole) : "");
    const davek = Math.ceil(cile.length / AI_DAVKA);
    const zaHlavicka = hlavicka ? `Hlavička: ${maskuj(hlavicka)}\n` : "";

    for (let d = 0; d < davek; d += 1) {
      if (imp.zruseno) return { chyba: null };
      prubeh(d + 1, davek);
      const davka = cile.slice(d * AI_DAVKA, (d + 1) * AI_DAVKA);
      const podleCisla = new Map(davka.map((r) => [r.radek, r]));
      const dotaz = zaHlavicka + davka.map((r) => `${r.radek}: ${maskuj(r.zdroj).slice(0, 400)}`).join("\n");
      let v;
      try {
        v = await SimteGen.ai.navrh(POUZITI, dotaz);
      } catch {
        v = null;
      }
      if (imp.zruseno) return { chyba: null };
      if (!v || !v.ok) return { chyba: (v && v.zprava) || SimteGen.t("import.ai_chyba") };
      const polozky = v.data && Array.isArray(v.data.polozky) ? v.data.polozky : [];
      for (const p of polozky) {
        if (!p || typeof p !== "object") continue;
        const r = podleCisla.get(Number(p.radek));
        if (!r) continue;
        const jmeno = text(p.jmeno, "jmeno");
        if (jmeno) r.jmeno = jmeno;
        const telefon = text(p.telefon, "telefon");
        if (telefon && !r.telefon) r.telefon = telefon;
        const spz = text(p.spz, "spz").toUpperCase();
        if (spz && !r.spz) r.spz = spz;
        const rozmer = normalizujRozmer(text(p.rozmer, "rozmer"));
        if (jeRozmer(rozmer)) r.rozmer = rozmer;
        if (Number.isInteger(p.pocet_kusu) && p.pocet_kusu >= 1 && p.pocet_kusu <= 8) r.pocet_kusu = p.pocet_kusu;
        if (TYPY.includes(p.typ)) { r.typ = p.typ; r.typZHromadne = false; }
        const znacka = text(p.znacka, "znacka");
        if (znacka) r.znacka = znacka;
        const pozice = text(p.pozice, "pozice").toUpperCase();
        if (pozice) r.pozice = pozice;
        const poznamka = text(p.poznamka, "poznamka");
        if (poznamka) r.poznamka = poznamka;
        // Ke štítku a k „Nahlásit“ jde návrh tak, jak ho AI vrátila — se
        // značkami místo telefonů, ne vložený text (ai.js, nahlasit).
        r.ai = p;
      }
    }
    return { chyba: null };
  }

  // ------------------------------------------------------- vyhodnocení
  function zhodnot(r) {
    if (!r.jmeno) r.problem = "chybi_jmeno";
    else if (!r.rozmer) r.problem = "chybi_rozmer";
    else if (!TYPY.includes(r.typ)) r.problem = "chybi_sezona";
    else if (r.duplicita) r.problem = "v_evidenci";
    else if (r.limit) r.problem = "limit";
    else if (r.chybaServeru) r.problem = "server";
    else r.problem = null;
  }

  function textProblemu(r) {
    if (r.problem === "chybi_jmeno") return SimteGen.t("import.chybi_jmeno");
    if (r.problem === "chybi_rozmer") return SimteGen.t("import.chybi_rozmer");
    if (r.problem === "chybi_sezona") return SimteGen.t("import.chybi_sezona");
    if (r.problem === "v_evidenci") return SimteGen.t("import.v_evidenci_radek");
    if (r.problem === "limit") return SimteGen.t("import.limit_radek");
    if (r.problem === "server") return SimteGen.chyba(r.chybaServeru, SimteGen.t("import.chyba_ulozit"));
    return "";
  }

  // Jen řádky, kterým sezónu nedal seznam ani zákazník u řádku. Řádek, který
  // tím přestane mít co doplnit, se zaškrtne.
  function doplnHromadnouSezonu() {
    if (!imp.hromadnaSezona) return;
    for (const r of imp.radky) {
      if (r.typ && !r.typZHromadne) continue;
      const predtim = r.problem;
      r.typ = imp.hromadnaSezona;
      r.typZHromadne = true;
      zhodnot(r);
      if (predtim === "chybi_sezona" && !r.problem) r.vybran = true;
    }
  }

  // Bez jména, rozměru nebo sezóny sadu uložit nejde; zaškrtnout ji jde až
  // po doplnění. „Už v evidenci“ zákazník smí vědomě uložit.
  function lzeUlozit(r) {
    return !["chybi_jmeno", "chybi_rozmer", "chybi_sezona"].includes(r.problem);
  }

  async function zkontrolujEvidenci(radky) {
    if (!radky.length) return true;
    try {
      const { ok, data } = await api("/api/import-sad", "POST", {
        akce: "zkontrolovat",
        radky: radky.map((r) => ({ radek: r.id, jmeno: r.jmeno, telefon: r.telefon, rozmer: r.rozmer })),
      });
      if (!ok) return false;
      const podleId = new Map(radky.map((r) => [r.id, r]));
      for (const v of data.radky || []) {
        const r = podleId.get(Number(v.radek));
        if (r) r.duplicita = !!v.duplicita;
      }
      imp.zbyva = typeof data.zbyva === "number" ? data.zbyva : null;
      return true;
    } catch {
      return false;
    }
  }

  // -------------------------------------------------------- vykreslení
  function vybrane() {
    return imp.radky.filter((r) => r.vybran && lzeUlozit(r));
  }

  function popisRadku(r) {
    return [r.typ ? SimteGen.t(`typ.${r.typ}`) : "",
      SimteGen.t("import.ks", { n: r.pocet_kusu || 4 }), r.znacka].filter(Boolean).join(" · ");
  }

  function zaskrtavatko(r) {
    const vyber = prvek("input", "vyber");
    vyber.type = "checkbox";
    vyber.disabled = !lzeUlozit(r);
    vyber.checked = r.vybran && !vyber.disabled;
    vyber.setAttribute("aria-label", SimteGen.t("import.ulozit_sadu",
      { jmeno: r.jmeno || SimteGen.t("import.bez_jmena") }));
    vyber.addEventListener("change", () => {
      r.vybran = vyber.checked;
      obnovSouhrn();
      obnovAkce();
    });
    return vyber;
  }

  function tlacitkoRadku(r, sDetailem) {
    const b = prvek("button", "hlavni");
    b.type = "button";
    b.appendChild(prvek("strong", "", [r.jmeno || SimteGen.t("import.bez_jmena"), sDetailem ? r.spz : ""]
      .filter(Boolean).join(" · ")));
    if (sDetailem) {
      const udaje = prvek("span");
      if (r.rozmer) {
        udaje.appendChild(prvek("span", "rozmer", r.rozmer));
        udaje.appendChild(document.createTextNode(" · "));
      }
      udaje.appendChild(document.createTextNode(popisRadku(r)));
      b.appendChild(udaje);
      b.appendChild(prvek("span", "imp-zdroj", r.zdroj));
    }
    b.addEventListener("click", () => otevriPanelImportu(r));
    return b;
  }

  function doplnkyRadku(kontejner, r) {
    if (r.problem) kontejner.appendChild(prvek("div", "zprava chyba", textProblemu(r)));
    if (r.ai && window.SimteGen && SimteGen.ai) kontejner.appendChild(SimteGen.ai.stitek(POUZITI, r.ai));
  }

  function radekSeznamu(r) {
    const radek = prvek("div", "radek imp-radek");
    radek.appendChild(zaskrtavatko(r));
    const telo = prvek("div", "imp-telo");
    telo.appendChild(tlacitkoRadku(r, true));
    doplnkyRadku(telo, r);
    radek.appendChild(telo);
    radek.appendChild(prvek("span", "vpravo", r.pozice || "—"));
    return radek;
  }

  function radekTabulky(r) {
    const tr = prvek("tr");
    const bunka = (obsah, trida) => {
      const td = prvek("td", trida || "");
      if (obsah instanceof Node) td.appendChild(obsah);
      else td.textContent = obsah == null || obsah === "" ? "—" : String(obsah);
      tr.appendChild(td);
      return td;
    };
    bunka(zaskrtavatko(r));
    const jmeno = bunka(tlacitkoRadku(r, false));
    if (r.problem) jmeno.appendChild(prvek("div", "zprava chyba", textProblemu(r)));
    bunka(r.telefon);
    bunka(r.spz);
    bunka(r.rozmer, "rozmer-bunka");
    bunka(String(r.pocet_kusu || 4));
    bunka(r.typ ? SimteGen.t(`typ.${r.typ}`) : "");
    bunka(r.znacka);
    bunka(r.pozice);
    const zdroj = bunka(r.zdroj, "imp-zdroj");
    if (r.ai && window.SimteGen && SimteGen.ai) zdroj.appendChild(SimteGen.ai.stitek(POUZITI, r.ai));
    return tr;
  }

  function siroke() {
    return window.matchMedia("(min-width: 1200px)").matches;
  }

  function obnovSouhrn() {
    const k_doplneni = imp.radky.filter((r) => !lzeUlozit(r)).length;
    const v_evidenci = imp.radky.filter((r) => r.problem === "v_evidenci").length;
    const casti = [SimteGen.pocet(imp.radky.length, "pocet.sada")];
    if (k_doplneni) casti.push(SimteGen.t("import.k_doplneni", { n: k_doplneni }));
    if (v_evidenci) casti.push(SimteGen.t("import.v_evidenci", { n: v_evidenci }));
    const text = imp.radky.length ? casti.join(" · ") : "";
    $("imp-souhrn").textContent = text;
    $("imp-souhrn-levy").textContent = text;

    // Zkušební období: hláška dřív, než zákazník narazí — není to chyba,
    // je to cesta k předplatnému.
    const nad = imp.zbyva != null && vybrane().length > imp.zbyva;
    $("imp-limit").hidden = !nad || imp.krok === 3;
    if (nad) $("imp-limit-text").textContent = SimteGen.t("import.limit", { n: imp.zbyva });
  }

  function vykresliNavrh() {
    const seznam = $("imp-seznam");
    const obal = $("imp-tabulka-obal");
    const telo = $("imp-tabulka-telo");
    vyprazdni(telo);
    obal.hidden = true;
    $("imp-hromadne").hidden = !imp.radky.length;
    if (imp.bezi && imp.krok === 2 && !imp.ulozene.length) {
      kostra(seznam);
      return;
    }
    vyprazdni(seznam);
    if (!imp.radky.length) {
      if (imp.krok === 2 && !imp.ulozene.length) {
        const prazdne = prvek("div", "prazdno");
        prazdne.appendChild(prvek("p", "", SimteGen.t("import.prazdno")));
        const zpet = prvek("button", "tlacitko vedlejsi", SimteGen.t("import.upravit_text"));
        zpet.type = "button";
        zpet.addEventListener("click", upravitText);
        prazdne.appendChild(zpet);
        seznam.appendChild(prazdne);
      }
    } else if (siroke()) {
      imp.radky.forEach((r) => telo.appendChild(radekTabulky(r)));
      obal.hidden = false;
    } else {
      imp.radky.forEach((r) => seznam.appendChild(radekSeznamu(r)));
    }
    obnovSouhrn();
    vykresliVysledek();
  }

  function vykresliVysledek() {
    const karta = $("imp-vysledek");
    const n = imp.ulozene.length;
    karta.hidden = !n;
    if (!n) return;
    $("imp-vysledek-titulek").textContent = SimteGen.t("import.ulozeno", { n });
    const cast = imp.radky.length > 0;
    $("imp-tisk-cast").hidden = !cast;
    $("imp-tisk-cast").textContent = SimteGen.t("import.tisk", { n });
    $("imp-otevrit-sklad").hidden = cast;
    if (cast) zprava("imp-vysledek-zprava", SimteGen.t("import.zbyva", { n: imp.radky.length }));
  }

  function vykresliAiVolbu() {
    const dostupne = !!(imp.ai && imp.ai.dostupne);
    const zapnuto = dostupne && !!imp.ai.zapnuto;
    $("imp-ai-volba").hidden = imp.krok !== 1 || !zapnuto;
    $("imp-ai-zapnout").hidden = imp.krok !== 1 || !dostupne || zapnuto;
    if (imp.krok === 1 && zapnuto && SimteGen.ai) SimteGen.ai.ukazano(POUZITI);
  }

  function obnovAkce() {
    const dal = $("imp-dal");
    const text = $("imp-text").value.trim();
    dal.setAttribute("aria-busy", String(imp.bezi));
    if (imp.krok === 1) {
      dal.textContent = SimteGen.t("import.rozdelit");
      dal.disabled = !text || imp.bezi;
    } else if (imp.krok === 2) {
      const n = vybrane().length;
      dal.textContent = SimteGen.t("import.ulozit", { n });
      // Během kontroly evidence (zlomek vteřiny) zůstává tlačítko aktivní:
      // klepnutí se zařadí a uloží se hned po ní (ulozitPoKontrole).
      // Během pomocníka AI ne — návrh ještě nikdo neviděl.
      dal.disabled = imp.bezi ? imp.aiBezi : !n;
    } else {
      dal.textContent = SimteGen.t("import.tisk", { n: imp.ulozene.length });
      dal.disabled = !imp.ulozene.length;
    }
    $("imp-soubor-tlacitko").hidden = imp.krok !== 1 || imp.bezi;
    $("imp-upravit").hidden = imp.krok !== 2 || imp.bezi || !imp.radky.length || imp.ulozene.length > 0;
    $("imp-zrusit").hidden = !imp.bezi || imp.krok !== 2 || !imp.aiBezi;
  }

  function nastavNadpis(id, klic) {
    const e = $(id);
    e.dataset.t = klic;
    e.textContent = SimteGen.t(klic);
  }

  // Vykreslení obrazovky nikdy nevolá samo sebe; pojistka pro případ, že by
  // ho během kreslení spustila událost (změna šířky okna, Zpět).
  let kresliSe = false;
  function zobrazKrok() {
    if (kresliSe) return;
    kresliSe = true;
    try {
      zobrazKrokTed();
    } finally {
      kresliSe = false;
    }
  }

  function zobrazKrokTed() {
    $("obrazovka-import").dataset.krok = String(imp.krok);
    $("imp-levy").className = imp.krok === 1 ? "sekce" : "sekce s4";
    $("imp-pravy").className = imp.krok === 3 ? "sekce" : "sekce s8";
    $("imp-text").readOnly = imp.krok !== 1;
    $("imp-napoveda").hidden = imp.krok !== 1;
    $("imp-ukazka").hidden = imp.krok !== 1;
    $("imp-ukazatel").children[1].classList.toggle("hotovo", imp.krok > 1);
    nastavNadpis("imp-pravy-titulek", imp.krok === 3 ? "import.vysledek" : "import.navrh");
    $("imp-sezona").querySelectorAll("button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.typ === imp.hromadnaSezona)));
    if (imp.krok === 1) zprava("imp-stav", "");
    vykresliAiVolbu();
    vykresliNavrh();
    obnovAkce();
  }

  // ------------------------------------------------------------ kroky
  function stavHistorie(krok) {
    return { ...(history.state || {}), obrazovka: "obrazovka-import", krok };
  }

  function reset() {
    imp.radky = [];
    imp.ulozene = [];
    imp.noviZakaznici = [];
    imp.hlavicka = null;
    imp.zbyva = null;
    imp.krok = 1;
    $("imp-text").value = "";
    zprava("imp-text-zprava", "");
    zprava("imp-vysledek-zprava", "");
    $("imp-ai-chyba").hidden = true;
  }

  async function rozdelit() {
    const text = $("imp-text").value;
    const vysledek = rozdelBezAI(text);
    if (vysledek.moc) {
      zprava("imp-text-zprava", SimteGen.t("import.moc_radku"), true);
      $("imp-text").setAttribute("aria-invalid", "true");
      return;
    }
    zprava("imp-text-zprava", "");
    $("imp-text").removeAttribute("aria-invalid");
    $("imp-ai-chyba").hidden = true;
    zprava("imp-vysledek-zprava", "");
    imp.radky = vysledek.radky;
    imp.hlavicka = vysledek.hlavicka;
    imp.krok = 2;
    imp.zruseno = false;
    imp.ulozitPoKontrole = false;
    history.pushState({ obrazovka: "obrazovka-import",
      uroven: ((history.state && history.state.uroven) || 0) + 1, krok: 2 }, "");
    imp.bezi = true;
    zobrazKrok();

    const nejasne = imp.radky.filter((r) => !rozdeleny(r));
    if (nejasne.length && aiPouzitelne() && $("imp-ai").checked) {
      imp.aiBezi = true;
      obnovAkce();
      const { chyba } = await rozdelAI(nejasne, imp.hlavicka, (hotovo, celkem) =>
        zprava("imp-stav", SimteGen.t("import.rozdeluji", { hotovo, celkem })));
      imp.aiBezi = false;
      if (chyba) {
        $("imp-ai-chyba").textContent = `${chyba} ${SimteGen.t("import.ai_chyba")}`;
        $("imp-ai-chyba").hidden = false;
      }
    }
    if (imp.krok !== 2) {
      imp.bezi = false;
      imp.ulozitPoKontrole = false;
      zprava("imp-stav", "");
      obnovAkce();
      return;
    }

    doplnHromadnouSezonu();
    zprava("imp-stav", SimteGen.t("import.kontroluji"));
    const zkontrolovano = await zkontrolujEvidenci(imp.radky);
    imp.bezi = false;
    zprava("imp-stav", zkontrolovano ? "" : SimteGen.t("import.chyba_kontrola"), !zkontrolovano);
    imp.radky.forEach((r) => { zhodnot(r); r.vybran = !r.problem; });
    zobrazKrok();
    if (imp.ulozitPoKontrole) {
      imp.ulozitPoKontrole = false;
      if (vybrane().length) ulozit();
    }
  }

  function upravitText() {
    if (imp.aiBezi) imp.zruseno = true;
    if (history.state && history.state.obrazovka === "obrazovka-import" && history.state.krok === 2) {
      history.back();
      return;
    }
    imp.krok = 1;
    zobrazKrok();
  }

  function radekKUlozeni(r) {
    return {
      radek: r.id, jmeno: r.jmeno, telefon: r.telefon, email: r.email, spz: r.spz, vozidlo: r.vozidlo,
      rozmer: r.rozmer, pocet_kusu: r.pocet_kusu || 4, typ: r.typ,
      znacka: r.znacka, pozice: r.pozice, poznamka: r.poznamka, zaplaceno: !!r.zaplaceno,
    };
  }

  async function ulozit() {
    const kUlozeni = vybrane();
    if (!kUlozeni.length || imp.bezi) return;
    imp.bezi = true;
    obnovAkce();
    zprava("imp-stav", "");
    zprava("imp-vysledek-zprava", "");
    const podleId = new Map(kUlozeni.map((r) => [r.id, r]));
    const nove = [];
    let chyba = "";
    const davek = Math.ceil(kUlozeni.length / ULOZ_DAVKA);
    for (let d = 0; d < davek; d += 1) {
      zprava("imp-stav", SimteGen.t("import.ukladam",
        { hotovo: Math.min((d + 1) * ULOZ_DAVKA, kUlozeni.length), celkem: kUlozeni.length }));
      const davka = kUlozeni.slice(d * ULOZ_DAVKA, (d + 1) * ULOZ_DAVKA);
      let odpoved;
      try {
        odpoved = await api("/api/import-sad", "POST", { akce: "ulozit", radky: davka.map(radekKUlozeni) });
      } catch {
        chyba = SimteGen.t("import.chyba_ulozit");
        break;
      }
      if (!odpoved.ok) {
        chyba = hlaska(odpoved.data, SimteGen.t("import.chyba_ulozit"));
        break;
      }
      for (const v of odpoved.data.radky || []) {
        const r = podleId.get(Number(v.radek));
        if (!r) continue;
        if (v.stav === "ulozeno" && v.sada) {
          nove.push({ r, sada: v.sada });
        } else {
          r.vybran = false;
          r.limit = v.stav === "limit";
          r.chybaServeru = v.stav === "limit" ? null : { kod: v.kod, chyba: v.chyba };
          zhodnot(r);
        }
      }
      for (const id of odpoved.data.nove_zakaznici || []) imp.noviZakaznici.push(id);
    }
    imp.bezi = false;
    zprava("imp-stav", chyba, !!chyba);

    if (nove.length) {
      const ulozeneId = new Set(nove.map((u) => u.r.id));
      imp.radky = imp.radky.filter((r) => !ulozeneId.has(r.id));
      imp.ulozene = imp.ulozene.concat(nove);
      hlasVysledekAI(nove);
      SimteGen.vratitelne(SimteGen.t("import.ulozeno", { n: nove.length }), () => vratitPrevod(true));
      if (!imp.radky.length) {
        imp.krok = 3;
        history.replaceState(stavHistorie(3), "");
      }
    }
    zobrazKrok();
  }

  // Měření modulu AI: přijal zákazník návrh, upravil ho, nebo ho zahodil?
  function hlasVysledekAI(nove) {
    if (!window.SimteGen || !SimteGen.ai) return;
    const odAI = nove.filter((u) => u.r.ai);
    const neulozene = imp.radky.filter((r) => r.ai && !r.vybran);
    if (odAI.length) SimteGen.ai.vysledek(POUZITI, odAI.some((u) => u.r.upraveno) ? "upraveno" : "prijato");
    else if (neulozene.length) SimteGen.ai.vysledek(POUZITI, "zamitnuto");
  }

  async function vratitPrevod(zToastu) {
    if (!imp.ulozene.length) return;
    let odpoved = null;
    try {
      odpoved = await api("/api/import-sad", "POST", {
        akce: "vratit",
        sady: imp.ulozene.map((u) => u.sada.id),
        zakaznici: imp.noviZakaznici,
      });
    } catch {
      odpoved = null;
    }
    if (!odpoved || !odpoved.ok) {
      if (zToastu) throw new Error(SimteGen.t("import.vratit_chyba"));
      zprava("imp-vysledek-zprava", SimteGen.t("import.vratit_chyba"), true);
      return;
    }
    const vracene = new Set((odpoved.data.vracene_sady || []).map(Number));
    const zpet = imp.ulozene.filter((u) => vracene.has(Number(u.sada.id)));
    const zustaly = imp.ulozene.filter((u) => !vracene.has(Number(u.sada.id)));
    zpet.forEach(({ r }) => { r.vybran = true; r.duplicita = false; r.limit = false; zhodnot(r); });
    imp.radky = zpet.map((u) => u.r).concat(imp.radky).sort((a, b) => a.id - b.id);
    imp.ulozene = zustaly;
    imp.noviZakaznici = [];
    if (imp.krok === 3) {
      imp.krok = 2;
      history.replaceState(stavHistorie(2), "");
    }
    zprava("imp-stav", zustaly.length
      ? `${SimteGen.t("import.vraceno")} ${SimteGen.t("import.vraceno_cast")}` : SimteGen.t("import.vraceno"));
    zobrazKrok();
  }

  // Tisk otevírá dialog prohlížeče; věta potvrdí, že se něco stalo
  // (persony: „neobjevilo se žádné potvrzení“).
  function tisknoutUlozene() {
    if (!imp.ulozene.length) return;
    tiskni(imp.ulozene.map((u) => u.sada));
    zprava("imp-vysledek-zprava", SimteGen.t("import.tisk_otevren", { n: imp.ulozene.length }));
  }

  // ------------------------------------------------------ panel úprav
  let panelRadek = null;
  let panelOkno = null;
  let panelTyp = "";

  function otevriPanelImportu(r) {
    panelRadek = r;
    panelTyp = r.typ;
    $("imp-p-jmeno").value = r.jmeno;
    $("imp-p-telefon").value = r.telefon;
    $("imp-p-spz").value = r.spz;
    $("imp-p-pocet").value = String(r.pocet_kusu || 4);
    $("imp-p-rozmer").value = r.rozmer;
    $("imp-p-znacka").value = r.znacka;
    $("imp-p-pozice").value = r.pozice;
    $("imp-p-poznamka").value = r.poznamka;
    $("imp-p-zaplaceno").checked = !!r.zaplaceno;
    chipyPanelu();
    panelOkno = SimteGen.panel($("imp-panel"), { priZavreni: () => { panelRadek = null; panelOkno = null; } });
  }

  function chipyPanelu() {
    $("imp-p-typ").querySelectorAll("button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.typ === panelTyp)));
  }

  async function hotovoPanelu() {
    const r = panelRadek;
    if (!r) return;
    const puvodne = `${r.jmeno}|${r.telefon}|${r.rozmer}`;
    const nove = {
      jmeno: orez($("imp-p-jmeno").value, "jmeno"),
      telefon: orez($("imp-p-telefon").value, "telefon"),
      spz: orez($("imp-p-spz").value, "spz").toUpperCase(),
      rozmer: normalizujRozmer($("imp-p-rozmer").value),
      znacka: orez($("imp-p-znacka").value, "znacka"),
      pozice: orez($("imp-p-pozice").value, "pozice").toUpperCase(),
      poznamka: orez($("imp-p-poznamka").value, "poznamka"),
    };
    const kusy = Number($("imp-p-pocet").value);
    const zmena = Object.keys(nove).some((k) => nove[k] !== r[k])
      || (Number.isInteger(kusy) && kusy >= 1 && kusy <= 8 && kusy !== r.pocet_kusu)
      || panelTyp !== r.typ || $("imp-p-zaplaceno").checked !== !!r.zaplaceno;
    Object.assign(r, nove);
    if (Number.isInteger(kusy) && kusy >= 1 && kusy <= 8) r.pocet_kusu = kusy;
    if (panelTyp && panelTyp !== r.typ) { r.typ = panelTyp; r.typZHromadne = false; }
    r.zaplaceno = $("imp-p-zaplaceno").checked;
    if (zmena) { r.upraveno = true; r.limit = false; r.chybaServeru = null; }
    const jinyClovek = `${r.jmeno}|${r.telefon}|${r.rozmer}` !== puvodne;
    if (jinyClovek) r.duplicita = false;
    zhodnot(r);
    if (!r.problem) r.vybran = true;
    if (panelOkno) panelOkno.zavri();
    vykresliNavrh();
    obnovAkce();
    if (jinyClovek && r.jmeno && r.rozmer) {
      await zkontrolujEvidenci([r]);
      zhodnot(r);
      if (r.problem) r.vybran = false;
      vykresliNavrh();
      obnovAkce();
    }
  }

  // ------------------------------------------------------ obsluha
  async function nactiStavAI() {
    if (!window.SimteGen || !SimteGen.ai) { imp.ai = null; return; }
    try {
      imp.ai = await SimteGen.ai.stav();
    } catch {
      imp.ai = null;
    }
  }

  function otevriImport() {
    if (imp.krok === 3) reset();
    if (imp.krok === 2 && !imp.radky.length && !imp.ulozene.length) imp.krok = 1;
    jdi("obrazovka-import");
    history.replaceState(stavHistorie(imp.krok), "");
    importObnov().catch(() => {});
  }

  // Otevření obrazovky (ze Skladu, z Dnes, zvenku přes window.ukaz):
  // ukáže rozpracovaný krok a zjistí, jestli je pomocník AI k dispozici.
  let obnovujeSe = false;
  async function importObnov() {
    if (obnovujeSe) return;
    obnovujeSe = true;
    try {
      zobrazKrok();
      await nactiStavAI();
      vykresliAiVolbu();
    } finally {
      obnovujeSe = false;
    }
  }

  // Účet a data: přepínač pomocníka AI (AI.md bod 7). Jen tam, kde ho
  // modul nabízí; zapnutý zůstane vidět, i kdyby přestal být dostupný,
  // ať ho jde vypnout.
  async function nactiAiUctu() {
    const sekce = $("ucet-ai");
    await nactiStavAI();
    const nabizi = !!imp.ai && (imp.ai.dostupne || imp.ai.zapnuto);
    sekce.hidden = !nabizi;
    if (nabizi) $("ucet-ai-zapnuto").checked = !!imp.ai.zapnuto;
  }

  $("ucet-ai-zapnuto").addEventListener("change", async (e) => {
    const chce = e.target.checked;
    e.target.disabled = true;
    zprava("ucet-ai-zprava", "");
    let s = null;
    try {
      s = await SimteGen.ai.zapni(chce);
    } catch {
      s = null;
    }
    e.target.disabled = false;
    if (!s || typeof s.zapnuto !== "boolean") {
      e.target.checked = !chce;
      zprava("ucet-ai-zprava", SimteGen.t("ai.chyba"), true);
      return;
    }
    imp.ai = s;
    e.target.checked = s.zapnuto;
    zprava("ucet-ai-zprava", SimteGen.t("obecne.ulozeno"));
  });

  // Ze Skladu je to odkaz v nadpisu (vidět i na počítači bez posouvání),
  // z prázdného stavu Dnes tlačítko.
  $("sklad-import").addEventListener("click", (e) => { e.preventDefault(); otevriImport(); });
  $("dnes-import").addEventListener("click", otevriImport);
  $("imp-text").addEventListener("input", () => {
    zprava("imp-text-zprava", "");
    $("imp-text").removeAttribute("aria-invalid");
    obnovAkce();
  });
  $("imp-dal").addEventListener("click", () => {
    if (imp.krok === 1) rozdelit();
    else if (imp.krok === 2 && imp.bezi) imp.ulozitPoKontrole = !imp.aiBezi;
    else if (imp.krok === 2) ulozit();
    else tisknoutUlozene();
  });
  $("imp-upravit").addEventListener("click", upravitText);
  $("imp-ukazka").addEventListener("click", () => {
    if (imp.bezi) return;
    $("imp-text").value = (UKAZKA[SimteGen.jazyk()] || UKAZKA.en).join("\n");
    obnovAkce();
    rozdelit();
  });
  $("imp-zrusit").addEventListener("click", () => { imp.zruseno = true; });
  $("imp-tisk-cast").addEventListener("click", tisknoutUlozene);
  $("imp-otevrit-sklad").addEventListener("click", () => {
    jdi("obrazovka-sklad");
    nactiSklad();
  });
  $("imp-vratit").addEventListener("click", async () => {
    $("imp-vratit").disabled = true;
    await vratitPrevod(false);
    $("imp-vratit").disabled = false;
  });
  $("imp-predplatit").addEventListener("click", () => otevriPredplatne());
  $("imp-ai-zapnout").addEventListener("click", async (e) => {
    e.preventDefault();
    jdi("obrazovka-ucet");
    nactiSchranku();
    await nactiAiUctu();
    if (!$("ucet-ai").hidden) {
      $("ucet-ai").scrollIntoView({ block: "center" });
      $("ucet-ai-zapnuto").focus();
    }
  });

  $("imp-soubor-tlacitko").addEventListener("click", () => $("imp-soubor").click());
  $("imp-soubor").addEventListener("change", async (e) => {
    const soubor = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!soubor) return;
    const pripona = /\.(csv|txt|tsv)$/i.test(soubor.name);
    const textovy = /^text\//.test(soubor.type || "");
    if ((!pripona && !textovy) || soubor.size > 2000000) {
      zprava("imp-text-zprava", SimteGen.t("import.spatny_soubor"), true);
      return;
    }
    try {
      const data = await soubor.arrayBuffer();
      let text;
      // CSV z českého Excelu bývá ve windows-1250, ne v UTF-8.
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
      } catch {
        text = new TextDecoder("windows-1250").decode(data);
      }
      if (text.includes("\u0000")) throw new Error("binární soubor");
      $("imp-text").value = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
      zprava("imp-text-zprava", "");
      obnovAkce();
    } catch {
      zprava("imp-text-zprava", SimteGen.t("import.spatny_soubor"), true);
    }
  });

  $("imp-sezona").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      imp.hromadnaSezona = b.dataset.typ;
      doplnHromadnouSezonu();
      zobrazKrok();
    }));
  $("imp-zaplaceno").addEventListener("change", (e) => {
    imp.radky.forEach((r) => { r.zaplaceno = e.target.checked; });
  });

  $("imp-p-typ").querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      panelTyp = b.dataset.typ;
      chipyPanelu();
    }));
  ["imp-p-spz", "imp-p-pozice"].forEach((id) =>
    $(id).addEventListener("input", (e) => {
      const velke = e.target.value.toUpperCase();
      if (velke === e.target.value) return;
      const kurzor = e.target.selectionStart;
      e.target.value = velke;
      e.target.setSelectionRange(kurzor, kurzor);
    }));
  $("imp-p-hotovo").addEventListener("click", hotovoPanelu);
  $("imp-p-zrusit").addEventListener("click", () => { if (panelOkno) panelOkno.zavri(); });

  // Šipka Zpět i systémové Zpět: z návrhu na vložený text, z textu tam,
  // odkud zákazník přišel (jdi ukládá úroveň historie, viz pneusklad.js).
  window.addEventListener("popstate", (e) => {
    if (!document.body.classList.contains("prihlasen")) return;
    if (!e.state || e.state.obrazovka !== "obrazovka-import") return;
    const chce = e.state.krok || 1;
    if (chce === 1) {
      if (imp.aiBezi) imp.zruseno = true;
      if (imp.krok === 3) reset();
      imp.krok = 1;
    } else if (imp.radky.length || imp.ulozene.length) {
      imp.krok = imp.radky.length ? 2 : 3;
    } else {
      imp.krok = 1;
    }
    // Návrat třeba z Účtu a dat, kde si zákazník pomocníka AI zapnul:
    // stav AI se zjistí znovu. Až v další úloze, mimo obsluhu Zpět.
    setTimeout(importObnov, 0);
  });

  window.matchMedia("(min-width: 1200px)").addEventListener("change", () => {
    if (imp.krok !== 1) vykresliNavrh();
  });

  // Hlavní tlačítko mění text podle kroku (i s počtem sad) — překládá ho
  // skript, ne data-t, aby ho přepnutí jazyka nevrátilo na „Rozdělit“.
  delete $("imp-dal").dataset.t;
  obnovAkce();

  window.importObnov = importObnov;
  window.nactiAiUctu = nactiAiUctu;
  window.rozdelBezAI = rozdelBezAI;
}());
