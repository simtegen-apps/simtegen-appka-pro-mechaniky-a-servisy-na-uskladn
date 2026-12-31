// Pneusklad — hlavní skript aplikace (build 18).
//
// Do buildu 17 stál celý inline v index.html. Chyba v inline skriptu má za
// soubor adresu stránky („/“, „/?aplikace=play“, „/?utm_source=…“) a počítadlo
// chyb šablony (simtegen.js → /api/chyba-stranky) z ní neumělo vyčíst místo:
// každá chyba skončila jako „jine“ a revize nepoznala příčinu. Ze souboru se
// chyba zapíše jako „pneusklad.js:řádek“.
//
// Přesunuto doslova, včetně odsazení — mění se jen chování popsané ve SPEC
// buildu 18. Kroky přihlášení (odeslání odkazu, návrat po přihlášení, první
// obrazovka po přihlášení) jsou ve web/prihlaseni.js, start aplikace
// (kdo je přihlášený, návštěva úvodu) zůstává v index.html.
//
// Klasický skript, ne modul: konstanty a funkce nahoře sdílí s prihlaseni.js
// a se startem v index.html jeden globální rozsah, jako když byly v jednom
// inline skriptu.
"use strict";
    const $ = (id) => document.getElementById(id);

    // Build 23, příčina „Maximum call stack size exceeded“ a obrazovek, které
    // se zvenku neotevřely ani nenačetly (recenze buildu 18 i 23): dřív tu
    // byla deklarace `function ukaz`. Funkce deklarovaná na nejvyšší úrovni
    // klasického skriptu JE vlastnost window.ukaz — řádek
    // `window.ukaz = otevriZvenku` níž proto přepsal i samotné ukaz a
    // otevriZvenku pak volalo samo sebe do nekonečna (start spadl, kontrola
    // se snímky otevírala obrazovky bez dat a menu zůstalo na Dnes).
    // Teď je vnitřní přepínání prepniObrazovku a `ukaz` je const: globální
    // lexikální jméno, které sdílí prihlaseni.js i start v index.html, ale
    // které window.ukaz (vstup pro šablonu a kontrolu) nepřepíše.
    const ukaz = prepniObrazovku;

    // Navigace hned na začátku (recenze buildu 18): window.ukaz (volá ho
    // šablona při otevření platby a vizuální kontrola se snímky obchodu),
    // menu a šipka Zpět. Funkce jsou deklarace (hoisting), takže tu už
    // existují. Kdyby cokoli níž při načtení spadlo, přepínání obrazovek
    // i jejich načítání dál funguje a počítadlo chyb ukáže místo pádu.
    window.ukaz = otevriZvenku;
    $("hlavicka-zpet").addEventListener("click", zpet);
    document.querySelectorAll(".navigace > button[data-obrazovka]").forEach((b) =>
      b.addEventListener("click", () => {
        const cil = b.dataset.obrazovka;
        jdi(cil);
        nactiHlavni(cil);
      }));

    const HLAVNI = ["obrazovka-dnes", "obrazovka-sklad",
                    "obrazovka-objednavky", "obrazovka-nastaveni"];

    // Nadpis v hlavičce je jeden pro celou appku a mění se podle obrazovky:
    // na 390 px není místo na dvě úrovně nadpisů a návrhový systém chce
    // jeden h1. Hodnota „zpet: true" rozsvítí v hlavičce tlačítko zpět.
    // Texty jsou ve web/texty.js (čeština i angličtina, klíč → věta); tady
    // jen klíč. Název produktu se nepřekládá.
    const TITULKY = {
      "obrazovka-nacitani": { titulek: "Pneusklad" },
      "obrazovka-prihlaseni": { titulek: "Pneusklad" },
      "obrazovka-dnes": { klic: "nav.dnes" },
      "obrazovka-sklad": { klic: "nav.sklad" },
      "obrazovka-zakaznici": { klic: "titulek.zakaznici", zpet: true },
      "obrazovka-zakaznik": { klic: "pole.zakaznik", zpet: true },
      "obrazovka-nova-sada": { klic: "sklad.nova_sada", zpet: true },
      "obrazovka-import": { klic: "import.nadpis", zpet: true },
      "obrazovka-sada": { klic: "pole.sada", zpet: true },
      "obrazovka-objednavky": { klic: "nav.objednavky" },
      "obrazovka-nova-objednavka": { klic: "obj.nova", zpet: true },
      "obrazovka-priprava": { klic: "dnes.pripravit_kola", zpet: true },
      "obrazovka-prehled": { klic: "titulek.prehled", zpet: true },
      "obrazovka-nastaveni": { klic: "nav.nastaveni" },
      "obrazovka-tym": { klic: "nast.tym", zpet: true },
      "obrazovka-ucet": { klic: "nast.ucet_data", zpet: true },
      "obrazovka-predplatne": { klic: "nast.predplatne", zpet: true },
    };

    const stav = {
      nastaveni: null,
      predplatne: null,
      cenik: null,
      obdobi: [],
      zkusebniDni: null,
      cenaDph: "",
      // cena = částka, která právě stojí v „Celkem k úhradě“ (vykresliCenik).
      objednavka: { varianta: "standard", mesice: 6, cena: null },
      sada: null,
      zakaznik: null,
      pohyby: [],
      novaSada: null,
      novaObjednavka: null,
      krok: 1,
      skladStav: "uskladneno",
      vybrane: new Map(),
      pripravaDen: null,
      pripravaPolozky: [],
      objednavkyOd: null,
      predObrazovkou: "obrazovka-dnes",
    };

    // ---------------------------------------------------------------- utils
    function bezpecne(hodnota) {
      return String(hodnota == null ? "" : hodnota)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    // Čísla, peníze a data píše všude simtegen.js (SimteGen.kc, datum,
    // pocet…) — jeden tvar ve všech appkách, nezlomitelné mezery uvnitř.
    function mm(desetiny) {
      if (!desetiny) return "—";
      return SimteGen.rozmer(desetiny / 10, "mm");
    }

    function korun(n) {
      return SimteGen.kc(Number(n || 0));
    }

    function varianty() {
      return (stav.cenik && stav.cenik.varianty) || [];
    }

    // S rokem: na štítku a v historii sady se data potkávají přes sezóny.
    function datumCesky(ts) {
      if (!ts) return "—";
      return SimteGen.datum(ts, { rok: true });
    }

    // Tvary množného čísla jsou ve slovníku (pocet.sada → 1 sada / 3 sady /
    // 5 sad, anglicky 1 set / 3 sets).
    function pocet(n, co) {
      return SimteGen.pocet(n, `pocet.${co}`);
    }

    // Hláška ze serveru. API mluví česky; česká obrazovka ji ukáže doslova,
    // anglická přes slovník (chyba.*). Co slovník nezná, nahradí záložní věta
    // volajícího — na anglické obrazovce nikdy čeština.
    const HLASKY_SERVERU = {
      "Nejste přihlášeni.": "chyba.neprihlasen",
      "Tělo požadavku musí být JSON.": "chyba.pozadavek",
      "Neplatný požadavek.": "chyba.pozadavek",
      "Neznámá akce.": "chyba.pozadavek",
      "Neznámý jazyk.": "chyba.pozadavek",
      "Požadavek musí přijít ze stránky aplikace.": "chyba.pozadavek",
      "Příliš mnoho požadavků. Zkuste to prosím za hodinu.": "chyba.mnoho",
      "Příliš mnoho pokusů. Zkuste to prosím za hodinu.": "chyba.mnoho",
      "Zadejte prosím platnou e-mailovou adresu.": "chyba.email",
      "Odeslání e-mailu se nepodařilo. Zkuste to prosím znovu.": "chyba.email_odeslani",
      "V ukázce pozvánky přijímat nejde.": "chyba.ukazka_pozvanky",
      "Ve vlastním servisu jste majitel, odejít z něj nejde.": "chyba.vlastni_servis",
      "V ukázce kolegy přidávat nejde. Tým si nastavíte ve vlastním účtu po přihlášení e-mailem.":
        "chyba.ukazka_kolegove",
      "Tato adresa patří majiteli servisu — účet je jeho, přidávat ji nemusíte.": "chyba.adresa_majitele",
      "Za poslední hodinu jste pozvali příliš mnoho adres. Zkuste to prosím později.": "chyba.pozvanky_limit",
      "Pozvánka nebyla nalezena.": "chyba.pozvanka",
      "Ve vlastním účtu už máte evidenci, a ta má přednost. Pozvánku přijměte z jiné e-mailové adresy, nebo nejdřív stáhněte data a smažte účet.": "chyba.vlastni_evidence",
      "Už pracujete v jiném servisu. Nejdřív z něj odejděte (Nastavení → Účet a data).": "chyba.jiny_servis",
      "Zvolte prosím variantu předplatného.": "chyba.varianta",
      "Zvolte prosím délku předplatného z nabídky.": "chyba.delka",
      "Ceník se teď nepodařilo načíst, objednávku jsme proto nepřijali. Zkuste to prosím za chvíli.":
        "chyba.cenik_nedostupny",
      "Zvolená varianta teď v ceníku není, objednávku jsme proto nepřijali. Vyberte prosím jinou, nebo nám napište.":
        "chyba.cenik_bez_varianty",
      "Cena předplatného se mezitím změnila, objednávku jsme proto nepřijali. Zkontrolujte prosím cenu a objednejte znovu.":
        "chyba.cena_se_zmenila",
      "Vyplňte prosím fakturační údaje (název nebo jméno, adresa, IČO máte-li).": "chyba.fakturace",
      "Máte už rozpracovanou objednávku — počkejte prosím na fakturu.": "chyba.rozpracovana",
      "Objednávka nebyla nalezena.": "chyba.nenalezeno",
      "Na tento den nemáte žádné naplánované objednávky.": "chyba.zadne_objednavky",
      "Sada nebyla nalezena.": "chyba.sada",
      "Tato sada je už vydaná.": "chyba.sada_vydana",
      "Zadejte prosím nové místo ve skladu.": "chyba.nove_misto",
      "Zadejte prosím jméno zákazníka.": "chyba.jmeno",
      "Zadejte prosím telefon — bez něj ho nepozvete na přezutí.": "chyba.telefon_prezuti",
      "Zadejte prosím telefon zákazníka.": "chyba.telefon",
      "Zákazník nebyl nalezen.": "chyba.zakaznik",
      "Zadejte prosím datum termínu.": "chyba.datum",
      "Vyberte zákazníka nebo napište jméno.": "chyba.vyber_zakaznika",
      "Máte přístup jen pro čtení. Požádejte správce účtu o vyšší oprávnění.": "chyba.jen_cteni",
      "Tuto část smí měnit jen správce účtu.": "chyba.jen_spravce",
      "Napište nám prosím, o co jde.": "schranka.kratka",
      "Za poslední hodinu jste poslali hodně zpráv — zkuste to prosím později.": "schranka.limit",
      "Teď přijímáme hodně hlášení — zkuste to prosím za hodinu.": "schranka.limit_vse",
      "Předplatné skončilo. Evidenci máte dál k nahlédnutí, zapisovat půjde po obnovení předplatného.": "chyba.predplatne",
      // Převést seznam (build 23, /api/import-sad)
      "Chybí jméno zákazníka.": "chyba.import_chybi_jmeno",
      "Chybí rozměr pneu.": "chyba.import_chybi_rozmer",
      "Najednou převedete nejvýš 500 řádků. Rozdělte seznam na části.": "chyba.import_moc_radku",
      "Najednou uložíte nejvýš 50 sad.": "chyba.import_moc_radku",
      "V seznamu není žádná sada k uložení.": "chyba.import_prazdne",
    };
    // Hlášky s číslem nebo časem uvnitř: vzor, klíč a jména proměnných.
    const HLASKY_VZORY = [
      [/^Zákazníka nelze smazat, dokud u vás má uskladněné sady \((\d+)\)/, "chyba.zakaznik_ma_sady", ["n"]],
      [/^Seznam jste dnes poslali už (\d+)×/, "chyba.seznam_limit", ["n"]],
      [/^Ve zkušebním režimu můžete mít uskladněno nejvýše (\d+) sad/, "chyba.zkusebni_limit", ["n"]],
      [/^V tomhle čase už máte (\d+) \S+ a najednou zvládáte (\d+)\./, "chyba.plno", ["n", "kapacita"]],
      [/^Termín je mimo otevírací dobu \((.+)\)\./, "chyba.mimo_provoz", ["cas"]],
      [/^Termín zasahuje do pauzy na oběd \((.+)\)\./, "chyba.obed", ["cas"]],
      [/^Fakturační údaje jsou moc dlouhé \(max (\d+)/, "chyba.fakturace_dlouhe", ["n"]],
      [/^Za posledních 24 hodin jste objednávali už třikrát/, "chyba.objednavky_limit", []],
      [/^Tuhle objednávku už zrušit nejde/, "chyba.fakturovana", []],
      [/^Zpráva je moc dlouhá \(max (\d+)/, "schranka.dlouha", ["n"]],
    ];

    function hlaska(data, zalozni) {
      const text = data && data.chyba;
      if (!text) return zalozni;
      if (SimteGen.jazyk() === "cs") return text;
      const klic = HLASKY_SERVERU[text];
      if (klic) return SimteGen.t(klic);
      for (const [vzor, k, jmena] of HLASKY_VZORY) {
        const m = text.match(vzor);
        if (!m) continue;
        const promenne = {};
        jmena.forEach((j, i) => { promenne[j] = m[i + 1]; });
        return SimteGen.t(k, promenne);
      }
      return zalozni;
    }

    const NEPOVEDLO = () => SimteGen.t("obecne.nepovedlo");

    function dnesniDen() {
      const d = new Date();
      const p = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    }

    function posunDne(den, o) {
      const [r, m, d] = den.split("-").map(Number);
      const dt = new Date(Date.UTC(r, m - 1, d));
      dt.setUTCDate(dt.getUTCDate() + o);
      const p = (n) => String(n).padStart(2, "0");
      return `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`;
    }

    // Dny v týdnu ze slovníku: den.0 = neděle / Sunday … den.6 = sobota.
    const DNY_TYDNE = [0, 1, 2, 3, 4, 5, 6].map((i) => SimteGen.t(`den.${i}`));
    const ZKRATKY_DNU = [0, 1, 2, 3, 4, 5, 6].map((i) => SimteGen.t(`den_kratce.${i}`));

    // „2026-11-03“ je den kalendáře, ne okamžik: poskládá se v místním čase,
    // aby se o půlnoci nepřelil do vedlejšího dne.
    function denJakoDatum(den) {
      const [r, m, d] = den.split("-").map(Number);
      return new Date(r, m - 1, d);
    }

    function denCesky(den, sTydnem) {
      const datum = denJakoDatum(den);
      const text = SimteGen.datum(datum);
      return sTydnem ? `${DNY_TYDNE[datum.getDay()]} ${text}` : text;
    }

    function zkratkaDne(den) {
      return ZKRATKY_DNU[denJakoDatum(den).getDay()];
    }

    const NAZVY_TYPU = {
      zimni: SimteGen.t("typ.zimni"), letni: SimteGen.t("typ.letni"),
      celorocni: SimteGen.t("typ.celorocni"),
    };
    const NAZVY_UKONU = {
      prezuti: SimteGen.t("ukon.prezuti"), uskladneni: SimteGen.t("ukon.uskladneni"),
      vydej: SimteGen.t("ukon.vydej"), oprava: SimteGen.t("ukon.oprava"),
    };
    const NAZVY_ROLI = {
      spravce: SimteGen.t("role.spravce"), mechanik: SimteGen.t("role.mechanik"),
      cteni: SimteGen.t("role.cteni"),
    };
    const NAZVY_POHYBU = {
      prijem: SimteGen.t("pohyb.prijem"), vydej: SimteGen.t("pohyb.vydej"),
      presun: SimteGen.t("pohyb.presun"), kontrola: SimteGen.t("pohyb.kontrola"),
    };
    // Na štítku a v textu: „na discích“ / „bez disků“.
    const discich = (ano) => SimteGen.t(ano ? "disky.na_discich_male" : "disky.bez_disku_male");

    function nejmensiHloubka(sada) {
      const merene = [sada.hloubka_lp, sada.hloubka_pp, sada.hloubka_lz, sada.hloubka_pz]
        .filter((h) => h > 0);
      return merene.length ? Math.min.apply(null, merene) : 0;
    }

    function debounce(fn, ms) {
      let cas = null;
      return (...argumenty) => {
        clearTimeout(cas);
        cas = setTimeout(() => fn(...argumenty), ms);
      };
    }

    function zprava(id, text, jeChyba) {
      const el = $(id);
      el.className = jeChyba ? "zprava chyba" : "zprava";
      el.textContent = text || "";
    }

    function prazdno(text, tlacitko) {
      return `<div class="prazdno"><p>${bezpecne(text)}</p>${tlacitko || ""}</div>`;
    }

    // Chyba načtení: česky, co se stalo a co s tím. Ne prázdný seznam —
    // ten by tvrdil, že nic není.
    function chybaHtml(text) {
      return `<p class="hlaska chyba">${bezpecne(text)} ${bezpecne(SimteGen.t("chyba.pripojeni"))}</p>`;
    }

    // Načítání: tvar budoucího seznamu, ne kolečko.
    const KOSTRA_SEZNAMU = '<div class="kostra nizka"></div>'
      + '<div class="kostra nizka"></div><div class="kostra nizka"></div>';

    async function api(cesta, metoda, telo) {
      const odpoved = await fetch(cesta, {
        method: metoda,
        headers: telo ? { "Content-Type": "application/json" } : undefined,
        body: telo ? JSON.stringify(telo) : undefined,
      });
      const data = await odpoved.json().catch(() => ({}));
      // 402 = předplatné skončilo. Server o tom ví dřív než stránka (mohlo
      // vypršet s appkou otevřenou), tak se stav rovnou srovná a produktová
      // tlačítka zmizí. Hlášku zobrazí volající místo, jako každou jinou.
      if (odpoved.status === 402 && data.predplatne) {
        stav.predplatne = data.predplatne;
        vykresliPredplatne();
      }
      return { ok: odpoved.ok, data };
    }

    // ----------------------------------------------------------- navigation
    function prepniObrazovku(id) {
      document.querySelectorAll(".obrazovka").forEach((o) => {
        const aktivni = o.id === id;
        o.classList.toggle("aktivni", aktivni);
        o.hidden = !aktivni;
      });
      document.querySelectorAll(".navigace > button[data-obrazovka]").forEach((b) => {
        if (HLAVNI.indexOf(id) >= 0 && b.dataset.obrazovka === id) {
          b.setAttribute("aria-current", "page");
        } else {
          b.removeAttribute("aria-current");
        }
      });
      const popis = TITULKY[id] || { titulek: "Pneusklad" };
      $("hlavicka-titulek").textContent = popis.klic ? SimteGen.t(popis.klic) : popis.titulek;
      $("hlavicka-zpet").hidden = !popis.zpet;
      $("hlavicka-znacka").textContent = "";
      // Podle toho styl nahoře ukáže patičku jen na úvodu a v Účtu.
      // Build 18: data-aktivni-obrazovka, ne data-obrazovka — tím jsou
      // označená tlačítka menu, a body se stejným atributem bylo první shodou
      // selektoru [data-obrazovka=…] (klepnutí ze snímků obchodu v manifestu
      // pak klepla na body a nic se neotevřelo ani nenačetlo).
      document.body.dataset.aktivniObrazovka = id;
      window.scrollTo(0, 0);
    }
    // Zvenku — šablona otevírá platbu (otevriPlatbu v simtegen.js), vizuální
    // kontrola a snímky obchodu otevírají každou obrazovku — se obrazovka
    // otevírá i s daty. Samotné ukaz() jen přepne obrazovku: Sklad,
    // Zákazníci a Objednávky by zůstaly bez seznamu, kostry i prázdného
    // stavu (recenze buildu 18). Uvnitř aplikace načítají obsluhy samy
    // (jdi + nactiHlavni), proto se ukaz() nemění a nic se nenačte dvakrát.
    // Build 23 (recenze: „Maximum call stack size exceeded“ při startu):
    // window.ukaz smí běžet jen jednou naráz. Kdyby cokoli během otevírání
    // obrazovky zavolalo window.ukaz znovu (šablona při otevření platby,
    // kontrola se snímky, obsluha obrazovky), druhé volání jen přepne
    // obrazovku a nic dalšího nespustí — zacyklení nemůže vzniknout.
    // var, ne let: window.ukaz je zaregistrované už nahoře v souboru.
    var otevriZvenkuBezi = false;
    function otevriZvenku(id) {
      // Detail sady bez vybrané sady by byla prázdná plocha: otevře se Sklad,
      // ze kterého se sada vybírá.
      if (id === "obrazovka-sada" && !stav.sada) id = "obrazovka-sklad";
      if (otevriZvenkuBezi) {
        ukaz(id);
        return;
      }
      otevriZvenkuBezi = true;
      try {
        otevriZvenkuNacti(id);
      } finally {
        otevriZvenkuBezi = false;
      }
    }

    function otevriZvenkuNacti(id) {
      ukaz(id);
      // Nenačítá se jen tomu, o kom start už ví, že je odhlášený nebo bez
      // spojení. Dokud start běží (obnovBezi v index.html), načítá se hned:
      // kostra je vidět teď, data přijdou s relací z cookie a start po
      // dokončení obrazovku obnoví ještě jednou (poPrihlaseni → obnovAktivni).
      const startBezi = typeof obnovBezi !== "undefined" && obnovBezi;
      if (!document.body.classList.contains("prihlasen") && !startBezi) return;
      if (HLAVNI.indexOf(id) >= 0) stav.predObrazovkou = id;
      if (id === "obrazovka-predplatne") {
        vykresliPredplatne();
        nactiObjednavkyPredplatneho();
        doplnCenik();
        return;
      }
      // Stejná cesta jako po Vrátit: Příprava, Sezónní přehled a detail
      // sady mají vlastní načtení, ostatní nactiHlavni(id).
      obnovAktivni();
    }
    // window.ukaz a obsluha menu se registrují hned na začátku souboru
    // (pod const $): viz tam.

    // pushState with no URL change: the login redirect lands on "/" and a hash
    // router would fight it. Back pops to the previous screen.
    //
    // The app from Google Play has no address bar and no browser back button
    // of its own, so the arrow in the header must never pop out of the app.
    // Every pushed state carries its depth; at depth 0 (the app was just
    // opened, or came back from the privacy policy through "Zpět do
    // aplikace") the arrow opens the screen above instead.
    const NADRAZENE = {
      "obrazovka-sada": "obrazovka-sklad",
      "obrazovka-zakaznik": "obrazovka-zakaznici",
      "obrazovka-import": "obrazovka-sklad",
      "obrazovka-nova-objednavka": "obrazovka-objednavky",
      "obrazovka-predplatne": "obrazovka-nastaveni",
      "obrazovka-tym": "obrazovka-nastaveni",
      "obrazovka-ucet": "obrazovka-nastaveni",
    };

    function jdi(id) {
      if (HLAVNI.indexOf(id) >= 0) stav.predObrazovkou = id;
      const uroven = ((history.state && history.state.uroven) || 0) + 1;
      history.pushState({ obrazovka: id, uroven }, "");
      ukaz(id);
    }

    function nactiHlavni(cil) {
      if (cil === "obrazovka-dnes") nactiDnes();
      if (cil === "obrazovka-sklad") nactiSklad();
      if (cil === "obrazovka-objednavky") nactiObjednavky();
      if (cil === "obrazovka-zakaznici") nactiZakazniky();
      if (cil === "obrazovka-nastaveni") vykresliNastaveni();
      if (cil === "obrazovka-tym") nactiTym();
      if (cil === "obrazovka-ucet") nactiSchranku();
      // Build 23: Převést seznam a přepínač pomocníka AI v Účtu jsou ve
      // web/import.js. Volá se až v další úloze (setTimeout), ne uvnitř
      // tohoto volání: mezi oběma soubory tak nikdy nevznikne synchronní
      // kruh volání, a chyba v import.js nezastaví start ani menu.
      if (cil === "obrazovka-ucet" || cil === "obrazovka-import") {
        setTimeout(() => {
          const obsluha = cil === "obrazovka-ucet" ? window.nactiAiUctu : window.importObnov;
          if (typeof obsluha === "function") obsluha();
        }, 0);
      }
    }

    // Po Vrátit (a po každé změně, která se dá vzít zpět) se překreslí
    // obrazovka, na kterou se mechanik právě dívá — ať je to kterákoli.
    function obnovAktivni() {
      const aktivni = document.querySelector(".obrazovka.aktivni");
      const id = aktivni && aktivni.id;
      if (id === "obrazovka-priprava") nactiPripravu();
      else if (id === "obrazovka-prehled") nactiPrehled();
      else if (id === "obrazovka-sada" && stav.sada) obnovSadu(stav.sada.id);
      else nactiHlavni(id);
    }

    function zpet() {
      if (history.state && history.state.uroven > 0) {
        history.back();
        return;
      }
      const aktivni = document.querySelector(".obrazovka.aktivni");
      const cil = NADRAZENE[aktivni && aktivni.id] || "obrazovka-dnes";
      history.replaceState({ obrazovka: cil, uroven: 0 }, "");
      ukaz(cil);
      nactiHlavni(cil);
    }

    // Systémové Zpět (popstate) obsluhuje prihlaseni.js (krok 6): odhlášenému
    // dřív otevřelo Dnes (build 18). Šipka Zpět v hlavičce a menu se
    // registrují na začátku souboru.

    function chipy(kontejner, klic, hodnota) {
      kontejner.querySelectorAll("button").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset[klic] === hodnota)));
    }

    // ------------------------------------------------------- Code 39 barcode
    // Nine elements per character, three of them wide; even indexes are bars.
    // A cheap USB/Bluetooth scanner types the code back into the search field
    // as if it were a keyboard.
    const CODE39 = {
      0: "nnnwwnwnn", 1: "wnnwnnnnw", 2: "nnwwnnnnw", 3: "wnwwnnnnn",
      4: "nnnwwnnnw", 5: "wnnwwnnnn", 6: "nnwwwnnnn", 7: "nnnwnnwnw",
      8: "wnnwnnwnn", 9: "nnwwnnwnn",
      A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw",
      E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn",
      I: "nnwnnwwnn", J: "nnnnwwwnn", K: "wnnnnnnww", L: "nnwnnnnww",
      M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn", P: "nnwnwnnwn",
      Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
      U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw",
      Y: "wwnnwnnnn", Z: "nwwnwnnnn", "-": "nwnnnnwnw", "*": "nwnnwnwnn",
    };

    // One printer dot on a 203 dpi head. The narrow module is pinned to a
    // whole number of dots so that every bar edge lands on a dot boundary:
    // stretched to the label width it came out about 5.1 dots, the head
    // rounded that to 5 on one bar and 6 on the next, and a ±20 % error on
    // the element Code 39 measures everything against is a scan that fails.
    const BOD_MM = 0.125;
    const MODUL_ROLE = 3 * BOD_MM;  // 0.375 mm — Zebra ZD230, 203 dpi
    const MODUL_A4 = 2 * BOD_MM;    // 0.25 mm — laser has dots to spare
    const TICHA_ZONA = 11;          // modules; Code 39 needs >= 10 and >= 2.54 mm

    function carkodSvg(text, modulMm, vyskaMm) {
      const cisty = String(text || "").toUpperCase().replace(/[^0-9A-Z-]/g, "");
      if (!cisty) return "";
      const obdelniky = [];
      let x = TICHA_ZONA;
      for (const znak of `*${cisty}*`) {
        const vzor = CODE39[znak];
        if (!vzor) continue;
        for (let i = 0; i < 9; i += 1) {
          const sirka = vzor[i] === "w" ? 3 : 1;
          if (i % 2 === 0) {
            obdelniky.push(`<rect x="${x}" y="0" width="${sirka}" height="100"/>`);
          }
          x += sirka;
        }
        x += 1; // one narrow gap between characters
      }
      // Drop the gap trailing the stop character, add the far quiet zone.
      const moduly = x - 1 + TICHA_ZONA;
      const sirkaMm = (moduly * modulMm).toFixed(3);
      return `<svg class="carkod" width="${sirkaMm}mm" height="${vyskaMm}mm"`
        + ` viewBox="0 0 ${moduly} 100" preserveAspectRatio="none"`
        + ` role="img" aria-label="${bezpecne(SimteGen.t("stitek.carkod", { kod: cisty }))}">`
        + `${obdelniky.join("")}</svg>`;
    }

    // --------------------------------------------------------------- labels
    function stitekHtml(sada, archy) {
      const n = stav.nastaveni || {};
      const hloubky = [sada.hloubka_lp, sada.hloubka_pp, sada.hloubka_lz, sada.hloubka_pz]
        .map((h) => (h ? SimteGen.cislo(h / 10) : "—")).join(" / ");
      // Popisky polí na štítku jsou v jazyce toho, kdo tiskne; údaje
      // (jméno, SPZ, rozměr, místo) zůstávají, jak je pracovník zapsal.
      const kusy = SimteGen.t("stitek.kusu", { n: sada.pocet_kusu });
      const disky = discich(sada.na_discich);
      // 10 mm of bar height on the roll, 6.5 mm on the smaller A4 label —
      // both above the 6.35 mm Code 39 wants for a handheld scanner.
      return `<div class="stitek-sady">
        <div class="s-hlava">
          <span>${bezpecne(n.nazev || "Pneusklad")}</span>
          <span>${bezpecne(n.telefon || "")}</span>
        </div>
        <div class="s-kod">${bezpecne(sada.kod)}</div>
        ${carkodSvg(sada.kod, archy ? MODUL_A4 : MODUL_ROLE, archy ? 6.5 : 10)}
        <div class="s-radky">
          <div><strong>${bezpecne(sada.jmeno)}</strong> · ${bezpecne(sada.telefon)}</div>
          <div>${bezpecne(sada.spz || SimteGen.t("sada.bez_spz"))} · ${bezpecne(sada.vozidlo || "")}</div>
          <div>${bezpecne(NAZVY_TYPU[sada.typ] || sada.typ)} · ${bezpecne(sada.rozmer || "")}
               · ${bezpecne(kusy)} · ${bezpecne(disky)}</div>
          <div>${bezpecne(SimteGen.t("stitek.dezen", { hloubky }))}</div>
        </div>
        <div class="s-pata">
          <span class="s-pozice">${bezpecne(sada.pozice || "—")}</span>
          <span>${datumCesky(sada.datum_prijmu)}</span>
        </div>
      </div>`;
    }

    function tiskni(sady) {
      if (!sady.length) return;
      const format = (stav.nastaveni && stav.nastaveni.format_stitku) || "role_100x50";
      const archy = format === "a4_3x8";
      // margin 0 on both: the roll label IS the page, and the A4 sheet is
      // die-cut, so any print margin shifts every label off its backing.
      $("tisk-stranka").textContent = archy
        ? "@page { size: A4; margin: 0; }"
        : "@page { size: 100mm 50mm; margin: 0; }";
      $("tisk").className = archy ? "mriz" : "role";
      $("tisk").innerHTML = sady.map((s) => stitekHtml(s, archy)).join("");
      document.documentElement.classList.add("tisk-stitku");
      window.print();
    }

    // Po tisku štítku zpátky normální stránka: jinak by tlačítko
    // „Vytisknout seznam k obvolání“ dostalo stránku 100×50 mm.
    window.addEventListener("afterprint", () => {
      if (!document.documentElement.classList.contains("tisk-stitku")) return;
      document.documentElement.classList.remove("tisk-stitku");
      $("tisk-stranka").textContent = "";
    });

    // ---------------------------------------------------------- set renderer
    function sadaHtml(sada, sVyberem) {
      const hloubka = nejmensiHloubka(sada);
      const stitky = [NAZVY_TYPU[sada.typ] || sada.typ];
      if (sada.stav === "vydano") stitky.push(SimteGen.t("sada.vydano_male"));
      if (hloubka > 0 && hloubka < 40) stitky.push(SimteGen.t("sada.pod_4mm"));
      const vyber = sVyberem
        ? `<input type="checkbox" class="vyber vyber-sady" data-id="${sada.id}"
             aria-label="${bezpecne(SimteGen.t("sada.vybrat_k_tisku", { kod: sada.kod }))}"
             ${stav.vybrane.has(sada.id) ? "checked" : ""}>`
        : "";
      return `<div class="radek">
        ${vyber}
        <button class="hlavni otevri-sadu" data-id="${sada.id}" type="button">
          <strong>${bezpecne(sada.jmeno)}</strong>
          <span>${bezpecne(sada.kod)} · ${bezpecne(sada.spz || SimteGen.t("sada.bez_spz"))}
            · ${bezpecne(sada.rozmer || SimteGen.t("sada.bez_rozmeru"))} · ${bezpecne(stitky.join(" · "))}</span>
        </button>
        <span class="vpravo">${bezpecne(sada.pozice || "—")}<br>
          <span class="rozmer">${mm(hloubka)}</span></span>
      </div>`;
    }

    function vykresliSady(kontejner, sady, sVyberem, prazdnyText) {
      if (!sady.length) {
        kontejner.innerHTML = prazdno(prazdnyText || SimteGen.t("obecne.nic"));
        return;
      }
      kontejner.innerHTML = sady.map((s) => sadaHtml(s, sVyberem)).join("");
      kontejner.querySelectorAll(".otevri-sadu").forEach((b) =>
        b.addEventListener("click", () => otevriSadu(Number(b.dataset.id))));
      kontejner.querySelectorAll(".vyber-sady").forEach((c) =>
        c.addEventListener("change", () => {
          const id = Number(c.dataset.id);
          const sada = sady.find((s) => s.id === id);
          if (c.checked) stav.vybrane.set(id, sada);
          else stav.vybrane.delete(id);
          obnovTiskoveTlacitko();
        }));
    }

    function obnovTiskoveTlacitko() {
      const tlacitko = $("sklad-tisk");
      tlacitko.hidden = stav.vybrane.size === 0;
      tlacitko.textContent = SimteGen.t("sklad.tisk", { n: stav.vybrane.size });
    }

    // ------------------------------------------------------------ Dnes screen
    async function nactiDnes() {
      const den = dnesniDen();
      $("hlavicka-znacka").textContent = denCesky(den, true);
      const seznam = $("dnes-objednavky");
      if (!seznam.children.length) seznam.innerHTML = KOSTRA_SEZNAMU;

      const [objednavky, priprava, prehled] = await Promise.all([
        api(`/api/objednavky?od=${den}&do=${den}`, "GET"),
        api(`/api/priprava?den=${posunDne(den, 1)}`, "GET"),
        api("/api/prehled", "GET"),
      ]);

      const celkem = priprava.ok ? priprava.data.polozky.length : 0;
      const zbyva = priprava.ok ? priprava.data.zbyva : 0;
      $("pocet-priprava").textContent = priprava.ok ? String(zbyva) : "—";
      $("pocet-vyzva").textContent = prehled.ok ? String(prehled.data.vyzva.length) : "—";
      const hotovo = celkem ? Math.round(((celkem - zbyva) / celkem) * 100) : 0;
      $("dnes-stupnice").style.setProperty("--hodnota", `${hotovo}%`);
      $("dnes-stupnice-vpravo").textContent = celkem
        ? SimteGen.t("obecne.z", { hotovo: celkem - zbyva, celkem }) : SimteGen.t("dnes.nic_na_zitra");
      vykresliPredplatne();

      // Nový účet: v regálu nic, v kalendáři nic — místo nul věta, co sem
      // patří, a cesta k první sadě.
      const novy = prehled.ok && objednavky.ok && priprava.ok
        && !prehled.data.uskladneno && !objednavky.data.objednavky.length && !celkem;
      $("dnes-prazdno").hidden = !novy;
      $("dnes-obsah").hidden = novy;
      $("dnes-navod").hidden = !stav.nastaveni || !!stav.nastaveni.navod_viden;

      if (!objednavky.ok) {
        seznam.innerHTML = chybaHtml(SimteGen.t("dnes.chyba"));
        return;
      }
      // Nejbližších pět; celý den a týden je o klepnutí dál („Celý týden →“).
      vykresliObjednavky(seznam, objednavky.data.objednavky.slice(0, 5), false,
        SimteGen.t("dnes.nic_naplanovano"));
    }

    // Ukázková data z prázdného stavu: vlastní plnění produktu
    // (/api/ukazkova-data, záznamy s příznakem ukazka) — a stejně snadno pryč.
    async function naplnUkazku(zpravaId) {
      const { ok, data } = await api("/api/ukazkova-data", "POST", { akce: "naplnit" });
      if (!ok) {
        zprava(zpravaId, hlaska(data, SimteGen.t("ukazka.chyba_nahrat")), true);
        return false;
      }
      await nactiUcet();
      SimteGen.vratitelne(SimteGen.t("ukazka.nahrano",
        { sady: pocet(data.sad, "sada"), objednavky: pocet(data.objednavek, "objednavka") }),
        () => smazUkazku(zpravaId, true));
      return true;
    }

    async function smazUkazku(zpravaId, vraceni) {
      const { ok, data } = await api("/api/ukazkova-data", "POST", { akce: "smazat" });
      if (!ok) {
        if (vraceni) throw new Error(hlaska(data, NEPOVEDLO()));
        zprava(zpravaId, hlaska(data, SimteGen.t("ukazka.chyba_smazat")), true);
        return;
      }
      await nactiUcet();
      obnovAktivni();
      // Ukázkoví zákazníci, ke kterým jste zapsali vlastní sadu nebo
      // objednávku, bez ní smazat nejdou — zůstanou, a appka to řekne.
      zprava(zpravaId, data.ponechani
        ? SimteGen.t("ukazka.ponechani", { zakaznici: pocet(data.ponechani, "zakaznik") })
        : "");
      if (!vraceni) {
        SimteGen.vratitelne(SimteGen.t("ukazka.smazana"), async () => {
          const r = await api("/api/ukazkova-data", "POST", { akce: "naplnit" });
          if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
          await nactiUcet();
          obnovAktivni();
        });
      }
    }

    $("dnes-ukazka").addEventListener("click", async () => {
      $("dnes-ukazka").disabled = true;
      if (await naplnUkazku("dnes-prazdno-zprava")) nactiDnes();
      $("dnes-ukazka").disabled = false;
    });

    const hledejDnes = debounce(async (dotaz) => {
      const kontejner = $("dnes-nalezene");
      if (!dotaz) { kontejner.innerHTML = ""; return; }
      const { ok, data } = await api(
        `/api/sady?stav=vse&q=${encodeURIComponent(dotaz)}`, "GET");
      if (!ok) { kontejner.innerHTML = chybaHtml(SimteGen.t("hledani.chyba")); return; }
      // Pět nejlepších shod; celý výsledek je ve Skladu.
      vykresliSady(kontejner, data.sady.slice(0, 5), false, SimteGen.t("hledani.nic"));
    }, 250);

    $("hledani-dnes").addEventListener("input", (e) => hledejDnes(e.target.value.trim()));
    $("dnes-nova-sada").addEventListener("click", () => zacniNovouSadu());
    $("dlazdice-priprava").addEventListener("click", () => {
      stav.pripravaDen = posunDne(dnesniDen(), 1);
      jdi("obrazovka-priprava");
      nactiPripravu();
    });
    function otevriPrehled(e) {
      if (e) e.preventDefault();
      jdi("obrazovka-prehled");
      nactiPrehled();
    }
    $("dlazdice-vyzva").addEventListener("click", () => otevriPrehled());
    $("dnes-na-prehled").addEventListener("click", otevriPrehled);
    $("dnes-na-zakazniky").addEventListener("click", (e) => {
      e.preventDefault();
      jdi("obrazovka-zakaznici");
      nactiZakazniky();
    });
    $("dnes-na-objednavky").addEventListener("click", (e) => {
      e.preventDefault();
      jdi("obrazovka-objednavky");
      nactiObjednavky();
    });

    // ----------------------------------------------------------- Sklad screen
    async function nactiSklad() {
      const dotaz = $("hledani-sklad").value.trim();
      if (!$("sklad-seznam").children.length) $("sklad-seznam").innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api(
        `/api/sady?stav=${stav.skladStav}&q=${encodeURIComponent(dotaz)}`, "GET");
      if (!ok) {
        $("sklad-seznam").innerHTML = chybaHtml(SimteGen.t("sklad.chyba"));
        return;
      }
      $("sklad-cislo").textContent = SimteGen.cislo(data.uskladneno);
      vykresliSady($("sklad-seznam"), data.sady, true,
        dotaz ? SimteGen.t("hledani.nic")
          : stav.skladStav === "vydano" ? SimteGen.t("sklad.zadna_vydana")
            : SimteGen.t("sklad.prazdno"));
      obnovTiskoveTlacitko();
    }

    $("hledani-sklad").addEventListener("input", debounce(nactiSklad, 250));
    $("sklad-filtr").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.skladStav = b.dataset.stav;
        chipy($("sklad-filtr"), "stav", stav.skladStav);
        nactiSklad();
      }));
    $("sklad-nova-sada").addEventListener("click", () => zacniNovouSadu());
    $("sklad-tisk").addEventListener("click", () => tiskni([...stav.vybrane.values()]));

    // --------------------------------------------------------- Customers
    // The policy promises the shop can correct and delete a motorist's record
    // in the app, so there has to be a screen that actually does it.
    let odlozeneSmazani = null;

    async function nactiZakazniky() {
      const dotaz = $("hledani-zakaznici").value.trim();
      const kontejner = $("zakaznici-seznam");
      if (!kontejner.children.length) kontejner.innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api(
        `/api/zakaznici?q=${encodeURIComponent(dotaz)}`, "GET");
      if (!ok) {
        kontejner.innerHTML = chybaHtml(SimteGen.t("zakaznici.chyba"));
        return;
      }
      // Zákazník smazaný s nabídkou Vrátit je pryč hned, i když server
      // dostane pokyn až po ní (viz smazání zákazníka níž).
      const smazany = odlozeneSmazani && odlozeneSmazani.id;
      const zakaznici = data.zakaznici.filter((z) => z.id !== smazany);
      const celkem = data.celkem - (data.zakaznici.length - zakaznici.length);
      $("hlavicka-znacka").textContent = SimteGen.t("zakaznici.v_kartotece", { n: celkem });
      if (!zakaznici.length) {
        kontejner.innerHTML = prazdno(dotaz
          ? SimteGen.t("zakaznici.nikdo")
          : SimteGen.t("zakaznici.prazdno"));
        return;
      }
      kontejner.innerHTML = zakaznici.map((z) =>
        `<button class="radek otevri-zakaznika" data-id="${z.id}" type="button">
          <span class="hlavni"><strong>${bezpecne(z.jmeno)}</strong>
            <span>${bezpecne(z.telefon)}${z.email ? ` · ${bezpecne(z.email)}` : ""}</span></span>
          <span class="vpravo">${z.sad_uskladneno
            ? bezpecne(SimteGen.t("zakaznici.ve_skladu", { n: z.sad_uskladneno })) : "—"}</span>
        </button>`).join("");
      kontejner.querySelectorAll(".otevri-zakaznika").forEach((b) =>
        b.addEventListener("click", () =>
          otevriZakaznika(zakaznici.find((z) => z.id === Number(b.dataset.id)))));
    }

    $("hledani-zakaznici").addEventListener("input", debounce(nactiZakazniky, 250));

    // One screen for both jobs: zakaznik = null means "new". A separate form
    // for creating would be the same four fields twice, drifting apart the
    // first time one of them changes.
    function otevriZakaznika(zakaznik) {
      stav.zakaznik = zakaznik || null;
      const novy = !zakaznik;
      // A customer that does not exist yet has nothing to count and no number
      // to call, and nothing to store wheels against.
      $("zak-karta").hidden = novy;
      $("zak-smazat").hidden = novy;
      $("zak-nova-sada").hidden = novy;
      $("zak-ulozit").textContent = SimteGen.t(novy ? "zak.zalozit" : "obecne.ulozit");
      if (!novy) {
        $("zak-sad-uskladneno").textContent = zakaznik.sad_uskladneno;
        $("zak-sad-celkem").textContent = zakaznik.sad_celkem;
        $("zak-volat").href = `tel:${String(zakaznik.telefon).replace(/\s/g, "")}`;
      }
      $("zak-jmeno").value = novy ? "" : (zakaznik.jmeno || "");
      $("zak-telefon").value = novy ? "" : (zakaznik.telefon || "");
      $("zak-email").value = novy ? "" : (zakaznik.email || "");
      $("zak-poznamka").value = novy ? "" : (zakaznik.poznamka || "");
      zprava("zakaznik-zprava", "");
      jdi("obrazovka-zakaznik");
      $("hlavicka-titulek").textContent = novy ? SimteGen.t("zakaznici.novy") : zakaznik.jmeno;
    }

    $("zakaznici-novy").addEventListener("click", () => otevriZakaznika(null));

    // The reason a shop opens a customer at all: their wheels are in the boot
    // and they want them stored. Straight into the wizard, past the search.
    $("zak-nova-sada").addEventListener("click", () => {
      const z = stav.zakaznik;
      zacniNovouSadu({ id: z.id, jmeno: z.jmeno, telefon: z.telefon });
    });

    $("zak-ulozit").addEventListener("click", async () => {
      const novy = !stav.zakaznik;
      zprava("zakaznik-zprava", SimteGen.t(novy ? "obecne.zakladam" : "obecne.ukladam"));
      const telo = {
        akce: novy ? "novy" : "upravit",
        jmeno: $("zak-jmeno").value.trim(),
        telefon: $("zak-telefon").value.trim(),
        email: $("zak-email").value.trim(),
        poznamka: $("zak-poznamka").value.trim(),
      };
      if (!novy) telo.id = stav.zakaznik.id;

      $("zak-ulozit").disabled = true;
      const { ok, data } = await api("/api/zakaznici", "POST", telo);
      $("zak-ulozit").disabled = false;
      if (!ok) {
        return zprava("zakaznik-zprava",
          hlaska(data, SimteGen.t(novy ? "zak.chyba_zalozit" : "obecne.chyba_ulozit")), true);
      }
      if (novy) {
        // Back to the list, where the new name is now visible — same as after
        // a delete.
        zpet();
        nactiZakazniky();
        return;
      }
      // Keep the open record in step with the form, so a delete right after an
      // edit warns about the new name and not the old one.
      stav.zakaznik.jmeno = $("zak-jmeno").value.trim();
      stav.zakaznik.telefon = $("zak-telefon").value.trim();
      $("hlavicka-titulek").textContent = stav.zakaznik.jmeno;
      $("zak-volat").href = `tel:${stav.zakaznik.telefon.replace(/\s/g, "")}`;
      zprava("zakaznik-zprava", SimteGen.t("obecne.ulozeno"));
      nactiZakazniky();
    });

    $("zak-smazat").addEventListener("click", async () => {
      const z = stav.zakaznik;
      // Wheels in the rack block it — the server refuses too, but saying so
      // here saves a round trip and reads as an explanation, not an error.
      if (z.sad_uskladneno > 0) {
        return zprava("zakaznik-zprava",
          SimteGen.t("chyba.zakaznik_ma_sady", { n: z.sad_uskladneno }), true);
      }
      // Zákazník zmizí hned a appka nabídne Vrátit. Server ho ale maže
      // natvrdo i s historií vydaných sad, takže pokyn odejde až ve chvíli,
      // kdy nabídka Vrátit zmizí (nebo když appka odchází do pozadí).
      dokonciSmazani();
      odlozeneSmazani = { id: z.id, jmeno: z.jmeno };
      zpet();
      nactiZakazniky();
      SimteGen.vratitelne(z.sad_celkem
        ? SimteGen.t("zak.smazan_s_historii", { jmeno: z.jmeno, sady: pocet(z.sad_celkem, "sada") })
        : SimteGen.t("zak.smazan", { jmeno: z.jmeno }), () => {
        if (!odlozeneSmazani || odlozeneSmazani.id !== z.id) {
          throw new Error(SimteGen.t("zak.uz_smazany"));
        }
        zrusSmazani();
        nactiZakazniky();
      });
      hlidejNabidku(z.id);
    });

    // Nabídku Vrátit kreslí simtegen.js jako .sg-vratit; když z dokumentu
    // zmizí (vypršela, nebo ji nahradila jiná), smazání se dokončí.
    function hlidejNabidku(id) {
      const nabidka = document.querySelector(".sg-vratit");
      const hlidac = new MutationObserver(() => {
        if (nabidka && nabidka.isConnected) return;
        if (odlozeneSmazani && odlozeneSmazani.id === id) dokonciSmazani();
        else hlidac.disconnect();
      });
      odlozeneSmazani.hlidac = hlidac;
      hlidac.observe(document.body, { childList: true });
    }

    function zrusSmazani() {
      if (odlozeneSmazani && odlozeneSmazani.hlidac) odlozeneSmazani.hlidac.disconnect();
      odlozeneSmazani = null;
    }

    function dokonciSmazani() {
      const s = odlozeneSmazani;
      if (!s) return;
      zrusSmazani();
      // keepalive: požadavek doběhne, i když se appka právě zavírá.
      fetch("/api/zakaznici", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ akce: "smazat", id: s.id }),
      }).then(async (r) => {
        if (r.ok) return;
        const data = await r.json().catch(() => ({}));
        zprava("zakaznici-zprava", hlaska(data,
          SimteGen.t("zak.chyba_smazat", { jmeno: s.jmeno })), true);
        nactiZakazniky();
      }).catch(() => {
        zprava("zakaznici-zprava",
          SimteGen.t("zak.chyba_smazat", { jmeno: s.jmeno }), true);
        nactiZakazniky();
      });
    }

    window.addEventListener("pagehide", dokonciSmazani);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") dokonciSmazani();
    });
    // ------------------------------------------------------- New set wizard
    // zakaznik !== null comes from the customer screen: "uskladnit pneu tomuto
    // zákazníkovi" skips straight past step one's search.
    function zacniNovouSadu(zakaznik) {
      stav.novaSada = {
        zakaznik: zakaznik || null, typ: "zimni", naDiscich: 1,
        cena: (stav.nastaveni && stav.nastaveni.vychozi_cena) || 800,
      };
      stav.krok = 1;
      ["ns-hledat-zakaznika", "ns-jmeno", "ns-telefon", "ns-email", "ns-spz",
       "ns-vozidlo", "ns-rozmer", "ns-dezen", "ns-h-lp", "ns-h-pp", "ns-h-lz",
       "ns-h-pz", "ns-pozice", "ns-poznamka"].forEach((id) => { $(id).value = ""; });
      $("ns-pocet").value = "4";
      $("ns-cena").value = String(stav.novaSada.cena);
      $("ns-zakaznici").innerHTML = "";
      $("ns-varovani").hidden = true;
      chipy($("ns-typ"), "typ", "zimni");
      chipy($("ns-disky"), "disky", "1");
      vykresliVybranehoZakaznika();
      nactiNapovedy();
      zprava("ns-zprava", "");
      jdi("obrazovka-nova-sada");
      // With the customer already known, step one has nothing left to ask.
      ukazKrok(stav.novaSada.zakaznik ? 2 : 1);
    }

    function vykresliVybranehoZakaznika() {
      const z = stav.novaSada.zakaznik;
      $("ns-vybrany").hidden = !z;
      $("ns-novy").hidden = !!z;
      if (!z) return;
      $("ns-vybrany-jmeno").textContent = z.jmeno;
      $("ns-vybrany-telefon").textContent = z.telefon;
    }

    // Jedno hlavní tlačítko provede celým průvodcem; mění se jen jeho slovo.
    const TLACITKO_KROKU = ["obecne.pokracovat", "obecne.pokracovat", "obecne.pokracovat",
                            "ns.ulozit", "ns.vytisknout"];

    function ukazKrok(cislo) {
      stav.krok = cislo;
      for (let i = 1; i <= 5; i += 1) {
        $(`krok-${i}`).classList.toggle("aktivni", i === cislo);
      }
      $("krok-ukazatel").querySelectorAll("span").forEach((s, i) =>
        s.classList.toggle("hotovo", i < Math.min(cislo, 4)));
      $("hlavicka-znacka").textContent = cislo > 4
        ? SimteGen.t("obecne.hotovo") : SimteGen.t("ns.krok", { krok: cislo });
      $("ns-krok-zpet").hidden = cislo === 1 || cislo > 4;
      $("ns-krok-dal").textContent = SimteGen.t(TLACITKO_KROKU[cislo - 1]);
      window.scrollTo(0, 0);
    }

    const hledejZakazniky = debounce(async (dotaz) => {
      const kontejner = $("ns-zakaznici");
      if (!dotaz) { kontejner.innerHTML = ""; return; }
      const { ok, data } = await api(`/api/zakaznici?q=${encodeURIComponent(dotaz)}`, "GET");
      if (!ok) return;
      if (!data.zakaznici.length) {
        kontejner.innerHTML = prazdno(SimteGen.t("ns.nikdo"));
        return;
      }
      kontejner.innerHTML = data.zakaznici.map((z) =>
        `<button class="radek vyber-zakaznika" data-id="${z.id}" type="button"
                 data-jmeno="${bezpecne(z.jmeno)}" data-telefon="${bezpecne(z.telefon)}">
          <span class="hlavni"><strong>${bezpecne(z.jmeno)}</strong>
            <span>${bezpecne(z.telefon)}</span></span>
        </button>`).join("");
      kontejner.querySelectorAll(".vyber-zakaznika").forEach((b) =>
        b.addEventListener("click", () => {
          stav.novaSada.zakaznik = {
            id: Number(b.dataset.id),
            jmeno: b.dataset.jmeno,
            telefon: b.dataset.telefon,
          };
          vykresliVybranehoZakaznika();
          $("ns-zakaznici").innerHTML = "";
          $("ns-hledat-zakaznika").value = "";
        }));
    }, 250);

    $("ns-hledat-zakaznika").addEventListener("input", (e) =>
      hledejZakazniky(e.target.value.trim()));
    $("ns-zrusit-vyber").addEventListener("click", () => {
      stav.novaSada.zakaznik = null;
      vykresliVybranehoZakaznika();
    });
    $("ns-typ").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.novaSada.typ = b.dataset.typ;
        chipy($("ns-typ"), "typ", stav.novaSada.typ);
      }));
    $("ns-disky").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.novaSada.naDiscich = Number(b.dataset.disky);
        chipy($("ns-disky"), "disky", b.dataset.disky);
      }));

    // Capitals without the mechanic reaching for shift. The caret is only
    // restored when the text actually changed, otherwise typing in the middle
    // of a value would jump to the end on every keystroke.
    function velkaPismena(id) {
      const pole = $(id);
      pole.addEventListener("input", () => {
        const velke = pole.value.toUpperCase();
        if (velke === pole.value) return;
        const kurzor = pole.selectionStart;
        pole.value = velke;
        pole.setSelectionRange(kurzor, kurzor);
      });
    }
    ["ns-spz", "ns-pozice"].forEach(velkaPismena);

    // "2055516" -> "205/55 R16". Everything the mechanic types beyond the
    // eighth character is left alone, so "225/65 R16C" still works.
    function formatujRozmer(hodnota) {
      const znaky = String(hodnota).toUpperCase().replace(/[^0-9A-Z]/g, "");
      if (!/^\d/.test(znaky)) return String(hodnota).toUpperCase();
      let vysledek = znaky.slice(0, 3);
      if (znaky.length > 3) vysledek += `/${znaky.slice(3, 5)}`;
      if (znaky.length > 5) {
        const zbytek = znaky.slice(5).replace(/^R/, "");
        vysledek += ` R${zbytek}`;
      }
      return vysledek;
    }

    $("ns-rozmer").addEventListener("input", (e) => {
      // Only reformat while typing at the end — editing mid-value would fight
      // the caret.
      if (e.target.selectionStart !== e.target.value.length) return;
      e.target.value = formatujRozmer(e.target.value);
    });

    // Brands sold across Czech tyre shops, merged with whatever this shop has
    // written before. Static list first so a brand-new account still gets
    // suggestions on day one.
    const ZNACKY = [
      "Continental", "Michelin", "Goodyear", "Bridgestone", "Pirelli", "Dunlop",
      "Nokian", "Barum", "Matador", "Semperit", "Hankook", "Kumho", "Kleber",
      "Fulda", "Sava", "Firestone", "Yokohama", "Toyo", "Falken", "Vredestein",
      "Nexen", "Uniroyal", "Dębica", "Riken", "Lassa", "Apollo", "Maxxis",
      "Cooper", "Gislaved", "Laufenn", "Kormoran", "Tigar", "Mabor",
    ];

    function naplnSeznam(id, hodnoty) {
      $(id).innerHTML = hodnoty
        .map((h) => `<option value="${bezpecne(h)}"></option>`).join("");
    }

    async function nactiNapovedy() {
      naplnSeznam("seznam-znacky", ZNACKY);
      const { ok, data } = await api("/api/napovedy", "GET");
      if (!ok) return;
      // Shop's own values first — they are the likely answer.
      const znacky = data.znacky.concat(ZNACKY.filter((z) => !data.znacky.includes(z)));
      naplnSeznam("seznam-znacky", znacky);
      naplnSeznam("seznam-pozice", data.pozice);
      naplnSeznam("seznam-rozmery", data.rozmery);
      $("ns-pozice-napoveda").textContent = data.pozice.length
        ? SimteGen.t("ns.pouzivate", { pozice: data.pozice.slice(0, 3).join(", ") })
        : "";
    }

    function hloubkyZFormulare() {
      const cti = (id) => {
        const n = Number($(id).value.replace(",", "."));
        return Number.isFinite(n) && n > 0 ? Math.round(n * 10) : 0;
      };
      return {
        hloubka_lp: cti("ns-h-lp"), hloubka_pp: cti("ns-h-pp"),
        hloubka_lz: cti("ns-h-lz"), hloubka_pz: cti("ns-h-pz"),
      };
    }

    $("ns-krok-zpet").addEventListener("click", () => ukazKrok(Math.max(1, stav.krok - 1)));

    $("ns-krok-dal").addEventListener("click", async () => {
      zprava("ns-zprava", "");
      if (stav.krok === 1) {
        // Build 23 (persony): majitele kol mechanik u pultu často nezná —
        // „Zapíšu sadu pro auto 5AB 1187“ dřív skončilo na „Vyberte
        // zákazníka nebo zapište jméno“. Bez jména se pokračuje a sada se
        // zapíše pod SPZ (krok 2 ji vyžaduje); jméno a telefon se doplní
        // v kartotéce, až se majitel ozve. Telefon je nepovinný jako při
        // převodu seznamu.
        return ukazKrok(2);
      }
      if (stav.krok === 2) {
        if (!$("ns-spz").value.trim() && !$("ns-vozidlo").value.trim()) {
          return zprava("ns-zprava", SimteGen.t("ns.chyba_vozidlo"), true);
        }
        return ukazKrok(3);
      }
      if (stav.krok === 3) {
        // Not a blocker, just a heads-up: worn tyres are a sale, not an error.
        const hloubky = hloubkyZFormulare();
        const nejmensi = nejmensiHloubka(hloubky);
        if (nejmensi > 0 && nejmensi < 40) {
          $("ns-varovani").textContent = SimteGen.t("ns.varovani", { hloubka: mm(nejmensi) });
          $("ns-varovani").hidden = false;
        } else {
          $("ns-varovani").hidden = true;
        }
        return ukazKrok(4);
      }
      if (stav.krok === 4) return ulozNovouSadu();
      return tiskni([stav.sada]);
    });

    async function ulozNovouSadu() {
      const n = stav.novaSada;
      const telo = {
        typ: n.typ,
        spz: $("ns-spz").value.trim(),
        vozidlo: $("ns-vozidlo").value.trim(),
        rozmer: $("ns-rozmer").value.trim(),
        pocet_kusu: Number($("ns-pocet").value) || 4,
        dezen: $("ns-dezen").value.trim(),
        na_discich: stav.novaSada.naDiscich === 1,
        pozice: $("ns-pozice").value.trim(),
        cena_skladovani: Number($("ns-cena").value) || 0,
        poznamka: $("ns-poznamka").value.trim(),
        ...hloubkyZFormulare(),
      };
      if (n.zakaznik) {
        telo.zakaznik_id = n.zakaznik.id;
      } else {
        // Majitel neznámý: zákazník se jmenuje podle SPZ (nebo vozidla).
        telo.jmeno = $("ns-jmeno").value.trim() || telo.spz.toUpperCase() || telo.vozidlo;
        telo.telefon = $("ns-telefon").value.trim();
        telo.email = $("ns-email").value.trim();
      }

      $("ns-krok-dal").disabled = true;
      zprava("ns-zprava", SimteGen.t("obecne.ukladam"));
      const { ok, data } = await api("/api/sady", "POST", telo);
      $("ns-krok-dal").disabled = false;
      if (!ok) {
        return zprava("ns-zprava", hlaska(data, SimteGen.t("obecne.chyba_ulozit")), true);
      }
      zprava("ns-zprava", "");
      stav.sada = data.sada;
      $("ns-hotovo-kod").textContent = data.sada.kod;
      $("ns-hotovo-popis").textContent =
        `${data.sada.jmeno} · ${NAZVY_TYPU[data.sada.typ]} ${data.sada.rozmer || ""}`
        + ` · ${SimteGen.t("sada.misto", { misto: data.sada.pozice || SimteGen.t("obecne.neuvedeno") })}`;
      ukazKrok(5);
      $("ns-zprava").className = "zprava";
      $("ns-zprava").textContent = SimteGen.t("ns.ulozena");
    }

    $("ns-dalsi").addEventListener("click", () => zacniNovouSadu());
    $("ns-hotovo-kod").addEventListener("click", (e) => {
      e.preventDefault();
      otevriSadu(stav.sada.id);
    });
    // Právě uložená sada má být ve Skladu hned vidět: bez starého filtru
    // a hledání.
    $("ns-sklad").addEventListener("click", () => {
      stav.skladStav = "uskladneno";
      chipy($("sklad-filtr"), "stav", stav.skladStav);
      $("hledani-sklad").value = "";
      jdi("obrazovka-sklad");
      nactiSklad();
    });
    $("ns-objednat").addEventListener("click", () => zacniObjednavku(stav.sada));

    // --------------------------------------------------------- Set detail
    async function otevriSadu(id) {
      const { ok, data } = await api(`/api/sady/${id}`, "GET");
      if (!ok) {
        const aktivni = document.querySelector(".obrazovka.aktivni");
        zprava(ZPRAVA_OBRAZOVKY[aktivni && aktivni.id] || "dnes-zprava",
          hlaska(data, SimteGen.t("sada.chyba_otevrit")), true);
        return;
      }
      stav.sada = data.sada;
      stav.pohyby = data.pohyby;
      zprava("sada-zprava", "");
      jdi("obrazovka-sada");
      vykresliSadu();
    }

    // Detail znovu ze serveru (po výdeji, přesunu a jejich Vrátit): stav
    // i historie pohybů, aby deník ukazoval, co se opravdu stalo.
    async function obnovSadu(id) {
      const { ok, data } = await api(`/api/sady/${id}`, "GET");
      if (!ok || !stav.sada || stav.sada.id !== id) return;
      stav.sada = data.sada;
      stav.pohyby = data.pohyby;
      const aktivni = document.querySelector(".obrazovka.aktivni");
      if (aktivni && aktivni.id === "obrazovka-sada") vykresliSadu();
    }

    function vykresliSadu() {
      const s = stav.sada;
      const hloubka = nejmensiHloubka(s);
      $("hlavicka-titulek").textContent = s.kod;
      $("hlavicka-znacka").textContent = SimteGen.t(s.stav === "vydano" ? "sada.vydano" : "sada.uskladneno");

      const historie = stav.pohyby.map((p) =>
        `<li><time>${datumCesky(p.datum)}</time>
          <span>${bezpecne(NAZVY_POHYBU[p.typ] || p.typ)}${p.poznamka
            ? ` — ${bezpecne(p.poznamka)}` : ""}</span><span></span></li>`).join("");

      // Tři sekce: kola (čí jsou a v jakém stavu), kde leží a kolik stojí,
      // a deník pohybů. Hodnoty, které se měří nebo kódují, jsou v mono.
      const t = (klic, promenne) => bezpecne(SimteGen.t(klic, promenne));
      const telefon = String(s.telefon || "").replace(/\s/g, "");
      $("sada-telo").innerHTML = `
        <div class="sekce s7">
          <h2 class="sekce-titulek"><span>${t("sada.kola")}</span>
            ${telefon ? `<a href="tel:${bezpecne(telefon)}">${t("sada.zavolat")}</a>` : ""}</h2>
          <div class="karta vykres">
            <div class="radky">
              <div><span class="klic">${t("pole.zakaznik")}</span><span class="hodnota">${bezpecne(s.jmeno)}${
                s.telefon ? ` · ${bezpecne(s.telefon)}` : ""}</span></div>
              ${s.email ? `<div><span class="klic">E-mail</span><span class="hodnota">${bezpecne(s.email)}</span></div>` : ""}
              <div><span class="klic">${t("pole.vozidlo")}</span><span class="hodnota">
                <span class="mono">${bezpecne(s.spz || SimteGen.t("sada.bez_spz"))}</span>${s.vozidlo ? ` · ${bezpecne(s.vozidlo)}` : ""}</span></div>
              <div><span class="klic">${t("sada.typ_rozmer")}</span><span class="hodnota">
                ${bezpecne(NAZVY_TYPU[s.typ] || s.typ)} · <span class="mono">${bezpecne(s.rozmer || "—")}</span></span></div>
              <div><span class="klic">${t("sada.pocet")}</span><span class="hodnota">
                ${t("stitek.kusu", { n: s.pocet_kusu })} · ${bezpecne(discich(s.na_discich))}</span></div>
              ${s.dezen ? `<div><span class="klic">${t("sada.dezen")}</span><span class="hodnota">${bezpecne(s.dezen)}</span></div>` : ""}
              <div><span class="klic">${t("sada.hloubky")}</span><span class="hodnota mono">
                ${mm(s.hloubka_lp)} / ${mm(s.hloubka_pp)} / ${mm(s.hloubka_lz)} / ${mm(s.hloubka_pz)}</span></div>
            </div>
            ${hloubka > 0 && hloubka < 40
              ? `<p class="hlaska varovani">${t("sada.nabidnout", { hloubka: mm(hloubka) })}</p>` : ""}
          </div>
        </div>
        <div class="s5 pod-sebou">
        <div class="sekce">
          <h2 class="sekce-titulek"><span>${t("sada.ulozeni")}</span></h2>
          <div class="karta">
            <div class="radky">
              <div><span class="klic">${t("pole.misto_kratce")}</span><span class="hodnota mono">${bezpecne(s.pozice || SimteGen.t("obecne.neuvedeno"))}</span></div>
              <div><span class="klic">${t("sada.prijato")}</span><span class="hodnota">${datumCesky(s.datum_prijmu)}</span></div>
              ${s.datum_vydeje ? `<div><span class="klic">${t("sada.vydano")}</span><span class="hodnota">${datumCesky(s.datum_vydeje)}</span></div>` : ""}
              <div><span class="klic">${t("sada.cena")}</span><span class="hodnota">${korun(s.cena_skladovani)} · ${
                t(s.zaplaceno ? "sada.zaplaceno" : "sada.nezaplaceno")}</span></div>
            </div>
            ${s.poznamka ? `<p>${bezpecne(s.poznamka)}</p>` : ""}
            <div class="radka">
              <button class="tlacitko vedlejsi jen-role" id="sada-zaplaceno" type="button">
                ${t(s.zaplaceno ? "sada.zrusit_zaplaceni" : "sada.oznacit_zaplacene")}</button>
              <button class="tlacitko vedlejsi jen-zapis" id="sada-presunout" type="button">${t("sada.presunout")}</button>
            </div>
          </div>
        </div>
        <div class="sekce">
          <h2 class="sekce-titulek"><span>${t("sada.historie")}</span></h2>
          <ul class="denik">${historie || `<li><time>—</time><span>${t("sada.zadne_pohyby")}</span><span></span></li>`}</ul>
        </div>
        </div>`;

      $("sada-zaplaceno").addEventListener("click", async () => {
        const { ok, data } = await api(`/api/sady/${s.id}`, "POST",
          { akce: "zaplaceno", zaplaceno: !s.zaplaceno });
        if (!ok) return zprava("sada-zprava", hlaska(data, NEPOVEDLO()), true);
        stav.sada = data.sada;
        vykresliSadu();
      });

      $("sada-presunout").addEventListener("click", presunSadu);

      $("sada-vydat").textContent = SimteGen.t(s.stav === "vydano" ? "sada.vratit_na_sklad" : "sada.vydat");
    }

    // Přesun: nové místo se ptá aplikace (ne okno prohlížeče), přesun
    // proběhne hned a dá se vzít zpět na původní místo.
    async function presunSadu() {
      const sada = stav.sada;
      const puvodni = sada.pozice || "";
      const pozice = await SimteGen.zeptej(SimteGen.t("sada.kam_presouvate"), {
        popisek: SimteGen.t("pole.misto"), hodnota: puvodni, ano: SimteGen.t("sada.presunout_kratce"),
      });
      if (pozice === null || pozice.toUpperCase() === puvodni.toUpperCase()) return;
      const { ok, data } = await api(`/api/sady/${sada.id}`, "POST",
        { akce: "presunout", pozice: pozice.toUpperCase() });
      if (!ok) return zprava("sada-zprava", hlaska(data, SimteGen.t("sada.chyba_presun")), true);
      zprava("sada-zprava", "");
      await obnovSadu(sada.id);
      if (!puvodni) return zprava("sada-zprava", SimteGen.t("sada.presunuto", { misto: data.sada.pozice }));
      SimteGen.vratitelne(SimteGen.t("sada.presunuto", { misto: data.sada.pozice }), async () => {
        const r = await api(`/api/sady/${sada.id}`, "POST", { akce: "presunout", pozice: puvodni });
        if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
        await obnovSadu(sada.id);
      });
    }

    $("sada-tisk").addEventListener("click", () => tiskni([stav.sada]));
    $("sada-objednat").addEventListener("click", () => zacniObjednavku(stav.sada));

    // Výdej proběhne hned a nabídne Vrátit (server ho do 15 minut vezme
    // zpět i bez platného předplatného). Vrácení na sklad o sezónu později
    // se zeptá, kam sada jde.
    $("sada-vydat").addEventListener("click", async () => {
      const sada = stav.sada;
      if (sada.stav === "vydano") {
        const pozice = await SimteGen.zeptej(SimteGen.t("sada.kam_ukladate"), {
          popisek: SimteGen.t("pole.misto"), hodnota: sada.pozice || "", ano: SimteGen.t("sada.vratit_na_sklad"),
        });
        if (pozice === null) return;
        const { ok, data } = await api(`/api/sady/${sada.id}`, "POST",
          { akce: "vratit", pozice: pozice.toUpperCase() });
        if (!ok) return zprava("sada-zprava", hlaska(data, NEPOVEDLO()), true);
        await obnovSadu(sada.id);
        zprava("sada-zprava", SimteGen.t("sada.zpet_na_sklade",
          { misto: data.sada.pozice || SimteGen.t("obecne.neuvedeno") }));
        return;
      }
      const { ok, data } = await api(`/api/sady/${sada.id}`, "POST", { akce: "vydat" });
      if (!ok) return zprava("sada-zprava", hlaska(data, SimteGen.t("sada.chyba_vydej")), true);
      zprava("sada-zprava", "");
      await obnovSadu(sada.id);
      SimteGen.vratitelne(SimteGen.t("sada.vydana", { kod: sada.kod }), async () => {
        const r = await api(`/api/sady/${sada.id}`, "POST",
          { akce: "vratit", pozice: sada.pozice || "" });
        if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
        obnovAktivni();
      });
    });

    // ----------------------------------------------------- Bookings screen
    function vykresliObjednavky(kontejner, objednavky, sDatem, prazdnyText) {
      if (!objednavky.length) {
        kontejner.innerHTML = prazdno(prazdnyText);
        return;
      }
      let html = "";
      let poslednyDen = null;
      for (const o of objednavky) {
        if (sDatem && o.den !== poslednyDen) {
          poslednyDen = o.den;
          html += `<p class="stitek skupina-dne">${denCesky(o.den, true)}</p>`;
        }
        const zruseno = o.stav === "zruseno";
        const hotovo = o.stav === "hotovo";
        // Still planned, but its slot has already gone by — the shop needs to
        // see that before the customer rings asking where their wheels are.
        const poTerminu = !hotovo && !zruseno && !o.cely_den
          && (o.datum + o.delka_min * 60) < Math.floor(Date.now() / 1000);
        const disky = o.ukon === "prezuti" ? ` · ${discich(o.na_discich)}` : "";
        const stavy = [];
        if (hotovo) stavy.push(SimteGen.t("obj.stav_hotovo"));
        if (zruseno) stavy.push(SimteGen.t("obj.stav_zruseno"));
        if (poTerminu) stavy.push(SimteGen.t("obj.stav_po_terminu"));
        const t = (klic) => bezpecne(SimteGen.t(klic));
        html += `<div class="radek${zruseno ? " tlumeny" : ""}">
            <span class="poradi">${o.cely_den ? "—" : bezpecne(o.cas)}</span>
            <span class="hlavni"><strong>${bezpecne(o.nazev)}</strong>
              <span>${bezpecne(NAZVY_UKONU[o.ukon] || o.ukon)}${bezpecne(disky)} · ${o.delka_min} min${
                o.kod ? ` · ${bezpecne(o.kod)} · ${bezpecne(o.pozice || "—")}`
                      : ` · ${t("obj.bez_sady")}`}${
                stavy.length ? ` · ${bezpecne(stavy.join(" · "))}` : ""}</span></span>
          </div>
          <div class="radek-akce">
            ${o.kod ? `<button class="tlacitko vedlejsi otevri-sadu" data-id="${o.sada_id}" type="button">${t("pole.sada")}</button>` : ""}
            ${!zruseno ? `<button class="tlacitko vedlejsi jen-zapis obj-upravit" data-id="${o.id}" type="button">${t("obj.upravit")}</button>` : ""}
            ${!hotovo && !zruseno ? `<button class="tlacitko vedlejsi jen-zapis obj-hotovo" data-id="${o.id}" type="button">${t("obecne.hotovo")}</button>` : ""}
            ${!zruseno ? `<button class="tlacitko vedlejsi jen-zapis obj-zrusit" data-id="${o.id}" type="button">${t("obj.zrusit")}</button>` : ""}
          </div>`;
        if (o.poznamka) {
          html += `<p class="popisek">${bezpecne(o.poznamka)}</p>`;
        }
      }
      kontejner.innerHTML = html;
      kontejner.querySelectorAll(".otevri-sadu").forEach((b) =>
        b.addEventListener("click", () => otevriSadu(Number(b.dataset.id))));
      kontejner.querySelectorAll(".obj-upravit").forEach((b) =>
        b.addEventListener("click", () => {
          const objednavka = objednavky.find((x) => x.id === Number(b.dataset.id));
          if (objednavka) zacniObjednavku(null, objednavka);
        }));
      kontejner.querySelectorAll(".obj-hotovo").forEach((b) =>
        b.addEventListener("click", () => zmenObjednavku(b.dataset.id, { akce: "hotovo" })));
      // Zrušit hned, Vrátit vrátí objednávku do stavu, ve kterém byla.
      kontejner.querySelectorAll(".obj-zrusit").forEach((b) =>
        b.addEventListener("click", async () => {
          const objednavka = objednavky.find((x) => x.id === Number(b.dataset.id));
          const predtim = objednavka && objednavka.stav === "hotovo" ? "hotovo" : "planovano";
          if (!await zmenObjednavku(b.dataset.id, { akce: "zruseno" })) return;
          SimteGen.vratitelne(SimteGen.t("obj.zrusena", { nazev: objednavka ? objednavka.nazev : "" }), async () => {
            if (!await zmenObjednavku(b.dataset.id, { akce: predtim })) {
              throw new Error(NEPOVEDLO());
            }
          });
        }));
    }

    // The same booking row is tappable from three screens, so the error has to
    // land on the screen the mechanic is actually looking at.
    const ZPRAVA_OBRAZOVKY = {
      "obrazovka-objednavky": "obj-zprava",
      "obrazovka-priprava": "pripr-zprava",
      "obrazovka-dnes": "dnes-zprava",
      "obrazovka-prehled": "prehled-zprava",
      "obrazovka-zakaznici": "zakaznici-zprava",
      "obrazovka-sada": "sada-zprava",
    };

    async function zmenObjednavku(id, telo) {
      const aktivni = document.querySelector(".obrazovka.aktivni").id;
      const { ok, data } = await api(`/api/objednavky/${id}`, "POST", telo);
      if (!ok) {
        zprava(ZPRAVA_OBRAZOVKY[aktivni] || "dnes-zprava",
          hlaska(data, NEPOVEDLO()), true);
        return false;
      }
      zprava(ZPRAVA_OBRAZOVKY[aktivni] || "dnes-zprava", "");
      obnovAktivni();
      return true;
    }

    // Sedm dní s počtem objednávek: pás, ze kterého je vidět, kdy je nabito
    // a kdy je volno — čísla, ne ozdoba.
    function vykresliTyden(od, objednavky) {
      const dnes = dnesniDen();
      const pocty = new Map();
      for (const o of objednavky) {
        if (o.stav === "zruseno") continue;
        pocty.set(o.den, (pocty.get(o.den) || 0) + 1);
      }
      const dny = [];
      for (let i = 0; i < 7; i += 1) {
        const den = posunDne(od, i);
        const pocet = pocty.get(den) || 0;
        const tridy = [];
        if (den === dnes) tridy.push("dnes");
        if (!pocet) tridy.push("nula");
        dny.push(`<li class="${tridy.join(" ")}">${bezpecne(zkratkaDne(den))}
          <strong>${pocet}</strong></li>`);
      }
      $("obj-tyden").innerHTML = dny.join("");
    }

    async function nactiObjednavky() {
      if (!stav.objednavkyOd) stav.objednavkyOd = dnesniDen();
      const od = stav.objednavkyOd;
      const doKdy = posunDne(od, 6);
      $("obj-rozsah").textContent = `${denCesky(od, false)} – ${denCesky(doKdy, false)}`;
      if (!$("obj-seznam").children.length) $("obj-seznam").innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api(`/api/objednavky?od=${od}&do=${doKdy}`, "GET");
      if (!ok) {
        $("obj-seznam").innerHTML = chybaHtml(SimteGen.t("obj.chyba"));
        return;
      }
      vykresliTyden(od, data.objednavky);
      vykresliObjednavky($("obj-seznam"), data.objednavky, true,
        SimteGen.t("obj.prazdno"));
    }

    $("obj-drive").addEventListener("click", () => {
      stav.objednavkyOd = posunDne(stav.objednavkyOd || dnesniDen(), -7);
      nactiObjednavky();
    });
    $("obj-pozdeji").addEventListener("click", () => {
      stav.objednavkyOd = posunDne(stav.objednavkyOd || dnesniDen(), 7);
      nactiObjednavky();
    });
    $("obj-dnes").addEventListener("click", (e) => {
      e.preventDefault();
      stav.objednavkyOd = dnesniDen();
      nactiObjednavky();
    });
    $("obj-nova").addEventListener("click", () => zacniObjednavku(null));

    // ------------------------------------------------------- New booking
    // One screen for booking and for editing an existing one, so a changed
    // time runs exactly the same validation and "you are full" check.
    function zacniObjednavku(sada, objednavka) {
      const o = objednavka || null;
      stav.novaObjednavka = {
        id: o ? o.id : null,
        sada: o ? (o.sada_id ? { id: o.sada_id, kod: o.kod, jmeno: o.jmeno, pozice: o.pozice } : null)
                : (sada || null),
        ukon: o ? o.ukon : "prezuti",
        naDiscich: o ? (o.na_discich ? 1 : 0) : 1,
      };
      $("no-ulozit").textContent = SimteGen.t(o ? "no.ulozit_zmeny" : "no.zapsat");
      $("no-jmeno").value = o ? (o.jmeno_bez_zakaznika || "") : "";
      $("no-hledat").value = "";
      $("no-nalezene").innerHTML = "";
      $("no-poznamka").value = o ? (o.poznamka || "") : "";
      $("no-delka").value = String(o ? o.delka_min : 45);
      $("no-cas").value = o ? o.cas : "08:00";
      $("no-den").value = o ? o.den : posunDne(dnesniDen(), 1);
      $("no-cely-den").checked = !!(o && o.cely_den);
      chipy($("no-ukon"), "ukon", stav.novaObjednavka.ukon);
      chipy($("no-disky"), "disky", String(stav.novaObjednavka.naDiscich));
      zprava("no-zprava", "");
      vykresliVybranouSadu();
      vykresliProvoz();
      jdi("obrazovka-nova-objednavka");
      if (o) $("hlavicka-titulek").textContent = SimteGen.t("no.upravit");
    }

    // Opening hours next to the time field, plus the two fields that stop
    // making sense once the car simply waits all day.
    function vykresliProvoz() {
      const n = stav.nastaveni;
      const celyDen = $("no-cely-den").checked;
      $("no-cas-pole").hidden = celyDen;
      $("no-disky-pole").hidden = stav.novaObjednavka.ukon !== "prezuti";
      if (!n) return;
      $("no-provoz").textContent = celyDen
        ? SimteGen.t("no.cely_den_napoveda")
        : n.obed_do > n.obed_od
          ? SimteGen.t("no.otevreno_obed", { od: n.otevreno_od, do: n.otevreno_do, obed_od: n.obed_od, obed_do: n.obed_do })
          : SimteGen.t("no.otevreno", { od: n.otevreno_od, do: n.otevreno_do });
    }

    $("no-cely-den").addEventListener("change", vykresliProvoz);
    $("no-disky").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.novaObjednavka.naDiscich = Number(b.dataset.disky);
        chipy($("no-disky"), "disky", b.dataset.disky);
      }));

    function vykresliVybranouSadu() {
      const sada = stav.novaObjednavka.sada;
      $("no-vybrana").hidden = !sada;
      $("no-hledani-blok").hidden = !!sada;
      if (!sada) return;
      $("no-vybrana-kod").textContent = sada.kod;
      $("no-vybrana-jmeno").textContent = sada.jmeno;
      $("no-vybrana-pozice").textContent = sada.pozice || SimteGen.t("obecne.neuvedeno");
    }

    $("no-zrusit-vyber").addEventListener("click", () => {
      stav.novaObjednavka.sada = null;
      vykresliVybranouSadu();
    });

    $("no-hledat").addEventListener("input", debounce(async (e) => {
      const dotaz = e.target.value.trim();
      const kontejner = $("no-nalezene");
      if (!dotaz) { kontejner.innerHTML = ""; return; }
      const { ok, data } = await api(
        `/api/sady?stav=uskladneno&q=${encodeURIComponent(dotaz)}`, "GET");
      if (!ok) return;
      if (!data.sady.length) {
        kontejner.innerHTML = prazdno(SimteGen.t("hledani.nic"));
        return;
      }
      kontejner.innerHTML = data.sady.slice(0, 6).map((s) =>
        `<button class="radek vyber-sadu" data-id="${s.id}" type="button">
          <span class="hlavni"><strong>${bezpecne(s.jmeno)}</strong>
            <span>${bezpecne(s.kod)} · ${bezpecne(s.spz || "")}
              · ${bezpecne(NAZVY_TYPU[s.typ])} · ${bezpecne(SimteGen.t("sada.misto", { misto: s.pozice || "—" }))}</span></span>
        </button>`).join("");
      kontejner.querySelectorAll(".vyber-sadu").forEach((b) =>
        b.addEventListener("click", () => {
          stav.novaObjednavka.sada = data.sady.find((s) => s.id === Number(b.dataset.id));
          vykresliVybranouSadu();
        }));
    }, 250));

    $("no-ukon").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.novaObjednavka.ukon = b.dataset.ukon;
        chipy($("no-ukon"), "ukon", b.dataset.ukon);
        vykresliProvoz();
      }));

    $("no-ulozit").addEventListener("click", async () => {
      const o = stav.novaObjednavka;
      const telo = {
        den: $("no-den").value,
        cas: $("no-cas").value || "08:00",
        cely_den: $("no-cely-den").checked,
        ukon: o.ukon,
        na_discich: o.naDiscich === 1,
        delka_min: Number($("no-delka").value) || 45,
        poznamka: $("no-poznamka").value.trim(),
      };
      if (o.sada) telo.sada_id = o.sada.id;
      else telo.jmeno_bez_zakaznika = $("no-jmeno").value.trim();

      const cesta = o.id ? `/api/objednavky/${o.id}` : "/api/objednavky";
      if (o.id) telo.akce = "upravit";

      $("no-ulozit").disabled = true;
      zprava("no-zprava", SimteGen.t("obecne.ukladam"));
      let { ok, data } = await api(cesta, "POST", telo);

      // A full slot is a warning, not a refusal — the mechanic knows whether
      // two cars really fit. Confirm and send it again.
      if (!ok && data.kolize) {
        $("no-ulozit").disabled = false;
        const iTak = await SimteGen.potvrd(hlaska(data, SimteGen.t("no.kolize")), {
          popis: SimteGen.t("no.kolize_popis"),
          ano: SimteGen.t("no.zapsat_i_tak"), ne: SimteGen.t("no.jiny_cas"),
        });
        if (!iTak) {
          return zprava("no-zprava", "");
        }
        $("no-ulozit").disabled = true;
        zprava("no-zprava", SimteGen.t("obecne.ukladam"));
        ({ ok, data } = await api(cesta, "POST", { ...telo, potvrzeno: true }));
      }

      $("no-ulozit").disabled = false;
      if (!ok) return zprava("no-zprava", hlaska(data, SimteGen.t("obecne.chyba_ulozit")), true);
      stav.objednavkyOd = telo.den;
      jdi("obrazovka-objednavky");
      nactiObjednavky();
    });
    // -------------------------------------------------------- Preparation
    async function nactiPripravu() {
      if (!stav.pripravaDen) stav.pripravaDen = posunDne(dnesniDen(), 1);
      const dny = [dnesniDen(), posunDne(dnesniDen(), 1), posunDne(dnesniDen(), 2)];
      const nazvy = [SimteGen.t("pripr.dnes"), SimteGen.t("pripr.zitra"), denCesky(dny[2], false)];
      $("pripr-dny").innerHTML = dny.map((d, i) =>
        `<button data-den="${d}" type="button" aria-pressed="${d === stav.pripravaDen}">${bezpecne(nazvy[i])}</button>`
      ).join("");
      $("pripr-dny").querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => {
          stav.pripravaDen = b.dataset.den;
          nactiPripravu();
        }));

      $("pripr-nahled").hidden = true;
      if (!$("pripr-seznam").children.length) $("pripr-seznam").innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api(
        `/api/priprava?den=${stav.pripravaDen}`, "GET");
      if (!ok) {
        $("pripr-cislo").textContent = "—";
        $("pripr-akce").hidden = true;
        $("pripr-seznam").innerHTML = chybaHtml(SimteGen.t("pripr.chyba"));
        return;
      }
      stav.pripravaPolozky = data.polozky;
      const celkem = data.polozky.length;
      $("pripr-cislo").textContent = String(data.zbyva);
      $("pripr-souhrn").textContent = celkem
        ? SimteGen.t("pripr.souhrn", { hotovo: celkem - data.zbyva, celkem, den: denCesky(data.den, true) })
        : denCesky(data.den, true);
      // Bez objednávek není co připomínat ani co posílat.
      $("pripr-akce").hidden = !celkem;

      if (!celkem) {
        $("pripr-seznam").innerHTML = prazdno(SimteGen.t("pripr.prazdno"));
        return;
      }
      $("pripr-seznam").innerHTML = data.polozky.map((p) =>
        `<div class="radek${p.pripraveno ? " tlumeny" : ""}">
          <input type="checkbox" class="vyber pripr-hotovo" data-id="${p.id}"
                 aria-label="${bezpecne(SimteGen.t("pripr.kola_pripravena", { nazev: p.nazev }))}"
                 ${p.pripraveno ? "checked" : ""}>
          <span class="hlavni"><strong>${bezpecne(p.nazev)}</strong>
            <span>${p.cely_den ? bezpecne(SimteGen.t("obj.cely_den")) : bezpecne(p.cas)}
              · ${bezpecne(NAZVY_UKONU[p.ukon] || p.ukon)}${p.ukon === "prezuti"
                ? ` · ${bezpecne(discich(p.na_discich))}` : ""}${
              p.kod ? ` · ${bezpecne(p.kod)} · ${bezpecne(p.rozmer || "")}
                · ${bezpecne(SimteGen.t("stitek.kusu", { n: p.pocet_kusu }))}`
                : ` · ${bezpecne(SimteGen.t("obj.bez_sady"))}`}</span></span>
          <span class="vpravo">${p.kod ? bezpecne(p.pozice || "—") : ""}</span>
        </div>`).join("");

      $("pripr-seznam").querySelectorAll(".pripr-hotovo").forEach((c) =>
        c.addEventListener("change", async () => {
          await api(`/api/objednavky/${c.dataset.id}`, "POST",
            { akce: "pripraveno", pripraveno: c.checked });
          nactiPripravu();
        }));
    }

    $("pripr-email").addEventListener("click", async () => {
      zprava("pripr-zprava", SimteGen.t("obecne.odesilam"));
      const { ok, data } = await api("/api/priprava", "POST", { den: stav.pripravaDen });
      if (!ok) return zprava("pripr-zprava", hlaska(data, NEPOVEDLO()), true);
      if (data.nahled) {
        // Vývojové nasazení bez e-mailů: náhled místo odeslání.
        zprava("pripr-zprava", data.upozorneni ? SimteGen.t("pripr.nahled") : "");
        $("pripr-nahled").textContent = data.nahled;
        $("pripr-nahled").hidden = false;
        return;
      }
      zprava("pripr-zprava", SimteGen.t("pripr.odeslano", { objednavky: pocet(data.pocet, "objednavka") }));
    });

    // ------------------------------------------------ Připomínka do kalendáře
    // Majitel chtěl, aby appka sama připomněla, že se kola mají nachystat.
    // Pages Functions neumí cron a žádnou cizí službu na posílání připomínek
    // do manifestu netaháme, takže připomínku vystaví telefon sám: soubor
    // .ics s jednou událostí v 18:00 den PŘEDEM a s upozorněním na její
    // začátek. V popisu jsou kódy sad a místa v regálu, aby notifikace byla
    // k něčemu i bez otevření appky. Nic se nikam neposílá — soubor vzniká
    // v prohlížeči z dat, která už jsou na obrazovce.
    function icsText(den, polozky) {
      const nazevServisu = (stav.nastaveni && stav.nastaveni.nazev) || "Pneusklad";
      const vecerPredtim = posunDne(den, -1).replace(/-/g, "");
      const zacatek = `${vecerPredtim}T180000`;
      const konec = `${vecerPredtim}T181500`;
      const ucpat = (t) => String(t).replace(/[\\;,]/g, (z) => `\\${z}`).replace(/\n/g, "\\n");
      // Připomínka mluví jazykem toho, kdo si ji ukládá.
      const radky = polozky.map((p) => {
        const kola = p.kod
          ? SimteGen.t("ics.sada", { kod: p.kod, misto: p.pozice || SimteGen.t("obecne.neuvedeno") })
          : SimteGen.t("obj.bez_sady");
        const kdy = p.cely_den ? SimteGen.t("obj.cely_den") : p.cas;
        return `${kdy} ${p.nazev} — ${NAZVY_UKONU[p.ukon] || p.ukon}: ${kola}`;
      });
      const popis = `${SimteGen.t("ics.popis", { den: denCesky(den, true), objednavky: pocet(polozky.length, "objednavka") })}\n`
        + `${radky.join("\n")}\n\n${nazevServisu}`;
      // Plovoucí lokální čas (bez Z a bez TZID): událost patří do dne, jak ho
      // čte mechanik, a nepotřebuje k tomu celý VTIMEZONE.
      return [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//SimteGen//Pneusklad//CS",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        `UID:priprava-${den}-${Date.now()}@pneusklad.simtegen.cz`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
        `DTSTART:${zacatek}`,
        `DTEND:${konec}`,
        `SUMMARY:${ucpat(SimteGen.t("ics.nazev", { den: denCesky(den, false), n: polozky.length }))}`,
        `DESCRIPTION:${ucpat(popis)}`,
        "BEGIN:VALARM",
        "TRIGGER:PT0M",
        "ACTION:DISPLAY",
        `DESCRIPTION:${ucpat(SimteGen.t("ics.upozorneni"))}`,
        "END:VALARM",
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\r\n");
    }

    $("pripr-kalendar").addEventListener("click", () => {
      const den = stav.pripravaDen;
      const polozky = stav.pripravaPolozky || [];
      if (!polozky.length) {
        return zprava("pripr-zprava", SimteGen.t("pripr.neni_co_pripominat"), true);
      }
      const soubor = new Blob([icsText(den, polozky)],
        { type: "text/calendar;charset=utf-8" });
      const adresa = URL.createObjectURL(soubor);
      const odkaz = document.createElement("a");
      odkaz.href = adresa;
      odkaz.download = `priprava-${den}.ics`;
      document.body.appendChild(odkaz);
      odkaz.click();
      document.body.removeChild(odkaz);
      setTimeout(() => URL.revokeObjectURL(adresa), 10000);
      zprava("pripr-zprava",
        SimteGen.t("pripr.pripominka", { den: denCesky(posunDne(den, -1), false) }));
    });

    // ------------------------------------------------------------ Overview
    async function nactiPrehled() {
      if (!$("prehled-telo").children.length) {
        $("prehled-telo").innerHTML = `<div class="kostra vysoka"></div>${KOSTRA_SEZNAMU}`;
      }
      const { ok, data } = await api("/api/prehled", "GET");
      if (!ok) {
        $("prehled-akce").hidden = true;
        $("prehled-telo").innerHTML = chybaHtml(SimteGen.t("prehled.chyba"));
        return;
      }
      // Bez uskladněných sad není koho obvolat ani komu nabídnout pneu.
      $("prehled-akce").hidden = !data.vyzva.length;
      if (!data.uskladneno && !data.vyzva.length && !data.opotrebene.length
          && !data.nezaplacene.length) {
        $("prehled-telo").innerHTML = prazdno(SimteGen.t("prehled.prazdno"));
        return;
      }

      const t = (klic) => bezpecne(SimteGen.t(klic));
      const radek = (s, akce) =>
        `<div class="radek">
          <span class="hlavni"><strong>${bezpecne(s.jmeno)}</strong>
            <span>${bezpecne(s.kod)} · ${bezpecne(s.spz || "")}
              · ${bezpecne(NAZVY_TYPU[s.typ])} · ${bezpecne(SimteGen.t("sada.misto", { misto: s.pozice || "—" }))}${
              s.nejmensi_hloubka ? ` · ${mm(s.nejmensi_hloubka)}` : ""}</span></span>
          <span class="vpravo">${bezpecne(s.telefon)}</span>
        </div>
        <div class="radek-akce">
          <a class="tlacitko vedlejsi" href="tel:${bezpecne(String(s.telefon).replace(/\s/g, ""))}">${t("obecne.zavolat")}</a>
          <button class="tlacitko vedlejsi otevri-sadu" data-id="${s.id}" type="button">${t("pole.sada")}</button>
          ${akce || ""}
        </div>`;

      // Build 16: pod nadpisem sekce už není vysvětlující odstavec —
      // nadpis s počtem a řádky stačí.
      const sekce = (id, titulek, sady, akce) =>
        `<div class="sekce" id="${id}">
          <h2 class="sekce-titulek"><span>${t(titulek)}</span>
            <span>${SimteGen.cislo(sady.length)}</span></h2>
          <div class="seznam">${sady.length
            ? sady.map((s) => radek(s, akce ? akce(s) : "")).join("")
            : prazdno(SimteGen.t("prehled.nic"))}</div>
        </div>`;

      $("prehled-telo").innerHTML = `
        <div class="karta vykres" data-netisknout>
          <div class="cislo-radek">
            <span class="cislo-obri">${SimteGen.cislo(data.vyzva.length)}</span>
            <p>${t("prehled.obvolat_1")}<br>${t("prehled.obvolat_2")}</p>
          </div>
          <div class="radky">
            <div><span class="klic">${t("nast.uskladneno")}</span><span class="hodnota">${bezpecne(pocet(data.uskladneno, "sada"))}</span></div>
            <div><span class="klic">${t("prehled.nezaplaceno")}</span><span class="hodnota">${korun(data.dluh)}</span></div>
            <div><span class="klic">${t("prehled.nepripraveno")}</span><span class="hodnota">${SimteGen.cislo(data.nepripraveno)}</span></div>
          </div>
        </div>
        <div class="dva-sloupce">
        ${sekce("prehled-obvolat", "prehled.obvolat", data.vyzva)}
        ${sekce("prehled-opotrebene", "prehled.opotrebene", data.opotrebene)}
        ${sekce("prehled-nezaplacene", "prehled.nezaplacene", data.nezaplacene,
          (s) => `<button class="tlacitko vedlejsi jen-role oznac-zaplaceno" data-id="${s.id}" type="button">${t("prehled.zaplaceno")}</button>`)}
        </div>`;

      $("prehled-telo").querySelectorAll(".otevri-sadu").forEach((b) =>
        b.addEventListener("click", () => otevriSadu(Number(b.dataset.id))));
      $("prehled-telo").querySelectorAll(".oznac-zaplaceno").forEach((b) =>
        b.addEventListener("click", async () => {
          const sada = data.nezaplacene.find((s) => s.id === Number(b.dataset.id));
          const { ok: o, data: d } = await api(`/api/sady/${b.dataset.id}`, "POST",
            { akce: "zaplaceno", zaplaceno: true });
          if (!o) return zprava("prehled-zprava", hlaska(d, NEPOVEDLO()), true);
          nactiPrehled();
          SimteGen.vratitelne(SimteGen.t("prehled.sada_zaplacena", { kod: sada ? sada.kod : "" }), async () => {
            const r = await api(`/api/sady/${b.dataset.id}`, "POST",
              { akce: "zaplaceno", zaplaceno: false });
            if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
            nactiPrehled();
          });
        }));
    }

    // ----------------------------------------------------------- Settings
    function vykresliNastaveni() {
      const n = stav.nastaveni;
      if (!n) return;
      $("ucet-email").textContent = n.email;
      $("nast-role").textContent = NAZVY_ROLI[n.role] || n.role;
      $("nast-uskladneno").textContent = n.limit_sad
        ? SimteGen.t("nast.uskladneno_limit", { n: n.uskladneno, limit: n.limit_sad })
        : pocet(n.uskladneno, "sada");
      $("nast-nazev").value = n.nazev || "";
      $("nast-telefon").value = n.telefon || "";
      $("nast-adresa").value = n.adresa || "";
      $("nast-cena").value = String(n.vychozi_cena || 0);
      $("nast-otevreno-od").value = n.otevreno_od;
      $("nast-otevreno-do").value = n.otevreno_do;
      $("nast-obed-od").value = n.obed_od;
      $("nast-obed-do").value = n.obed_do;
      $("nast-soubezne").value = String(n.soubezne_objednavky || 1);
      chipy($("nast-format"), "format", n.format_stitku);
      vykresliFormatNapovedu(n.format_stitku);
      uplatniOpravneni();
      if (n.predplatne) stav.predplatne = n.predplatne;
      vykresliPredplatne();
    }

    // What to set where. Browser print dialogs default to a margin and to
    // "fit to page", and either one shifts a die-cut label off its backing —
    // so the two settings that matter are spelled out rather than assumed.
    function vykresliFormatNapovedu(format) {
      $("nast-format-napoveda").textContent = SimteGen.t(format === "a4_3x8"
        ? "nast.format_archy" : "nast.format_role");
    }

    // A label with made-up content, so the shop can line up the roll and test
    // the scanner without writing a real set into the warehouse first.
    const ZKUSEBNI_SADA = {
      kod: "25-0000", jmeno: SimteGen.t("nast.zkusebni_jmeno"), telefon: "601 000 000",
      spz: "1AB 2345", vozidlo: "Škoda Octavia", typ: "zimni",
      rozmer: "205/55 R16", pocet_kusu: 4, na_discich: 1,
      hloubka_lp: 62, hloubka_pp: 60, hloubka_lz: 58, hloubka_pz: 59,
      pozice: "A1-03", datum_prijmu: Math.floor(Date.now() / 1000),
    };

    $("nast-zkusebni-stitek").addEventListener("click", () => tiskni([ZKUSEBNI_SADA]));

    // Permissions are applied with two body classes rather than a list of
    // element ids: buttons rendered later from templates are then covered by
    // construction, and nothing can be forgotten when a screen grows a new
    // action.
    function uplatniOpravneni() {
      const role = (stav.nastaveni && stav.nastaveni.role) || "spravce";
      document.body.classList.toggle("jen-cteni", role === "cteni");
      document.body.classList.toggle("spravce", role === "spravce");
      // Majitel účtu (ne pozvaný kolega): jen on smí kupovat přes Google Play,
      // protože nákup se připíše na účet toho, kdo ho udělal.
      document.body.classList.toggle("vlastnik",
        role === "spravce" && !!stav.nastaveni && stav.nastaveni.vlastni_ucet !== false);
      $("ucet-odejit-blok").hidden = !stav.nastaveni || stav.nastaveni.vlastni_ucet !== false;
    }

    $("nast-format").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        stav.nastaveni.format_stitku = b.dataset.format;
        chipy($("nast-format"), "format", b.dataset.format);
        vykresliFormatNapovedu(b.dataset.format);
      }));

    $("nast-ulozit").addEventListener("click", async () => {
      zprava("nast-zprava", SimteGen.t("obecne.ukladam"));
      const { ok, data } = await api("/api/nastaveni", "POST", {
        nazev: $("nast-nazev").value.trim(),
        telefon: $("nast-telefon").value.trim(),
        adresa: $("nast-adresa").value.trim(),
        format_stitku: stav.nastaveni.format_stitku,
        vychozi_cena: Number($("nast-cena").value) || 0,
        soubezne_objednavky: Number($("nast-soubezne").value) || 1,
        otevreno_od: $("nast-otevreno-od").value,
        otevreno_do: $("nast-otevreno-do").value,
        obed_od: $("nast-obed-od").value,
        obed_do: $("nast-obed-do").value,
      });
      if (!ok) return zprava("nast-zprava", hlaska(data, SimteGen.t("obecne.chyba_ulozit")), true);
      stav.nastaveni = data.nastaveni;
      vykresliNastaveni();
      zprava("nast-zprava", SimteGen.t("obecne.ulozeno"));
    });
    // --------------------------------------------------------- Subscription
    // Jeden render pro tři místa: pruh na Dnes, řádek v Nastavení a celá
    // obrazovka Předplatné. Volá se po každé odpovědi, která stav nese
    // (/api/ja, /api/nastaveni) i po 402 — tak se nemůžou rozejít.
    const PRED_VETY = {
      zkusebni: "pred.veta_zkusebni",
      aktivni: "pred.veta_aktivni",
      vyprselo: "pred.veta_vyprselo",
    };

    // Kdy má smysl připomínat: zkušebka dva týdny předem, zaplacené období
    // měsíc předem (sezónu si servis musí stihnout objednat dřív, než mu
    // vyprší uprostřed přezouvání).
    const PRIPOMENOUT_ZKUSEBNI = 14;
    const PRIPOMENOUT_AKTIVNI = 30;

    function mesicu(n) {
      return pocet(n, "mesic");
    }

    function dnu(n) {
      return pocet(n, "den");
    }

    function vykresliPredplatne() {
      const p = stav.predplatne;
      const vyprselo = !!p && p.stav === "vyprselo";
      document.body.classList.toggle("bez-predplatneho", vyprselo);

      // --- pruh na Dnes: jen když je co říct ---
      const pruh = $("pruh-predplatne");
      const mez = p && p.stav === "aktivni" ? PRIPOMENOUT_AKTIVNI : PRIPOMENOUT_ZKUSEBNI;
      const konci = !!p && p.stav !== "vyprselo" && p.dni_zbyva <= mez;
      pruh.hidden = !p || (!vyprselo && !konci);
      if (!pruh.hidden) {
        pruh.className = vyprselo
          ? "hlaska chyba pruh-predplatne" : "hlaska varovani pruh-predplatne";
        // Počet sad v regálu je důvod, proč se předplatné obnovuje: kola tu
        // leží dál, ať appka platí nebo ne.
        const sady = stav.nastaveni && stav.nastaveni.uskladneno
          ? ` ${SimteGen.t("pruh.v_regalu", { sady: pocet(stav.nastaveni.uskladneno, "sada") })}` : "";
        pruh.textContent = vyprselo
          ? `${SimteGen.t("pruh.skoncilo")}${sady} ${SimteGen.t("pruh.obnovit")}`
          : `${SimteGen.t(p.stav === "zkusebni" ? "pruh.zkusebni_konci" : "pruh.predplatne_konci",
            { dny: dnu(p.dni_zbyva) })}${sady} ${SimteGen.t("pruh.prodlouzit")}`;
      }

      // --- řádek v Nastavení ---
      const radek = $("nast-plan");
      if (!p) {
        radek.textContent = "—";
      } else if (p.stav === "aktivni") {
        // Zakoupeno v aplikaci: kde se dá předplatné spravovat a zrušit.
        radek.textContent = SimteGen.t("pred.aktivni_do", { datum: datumCesky(p.plati_do) })
          + (p.poznamka === "Google Play" ? " · Google Play" : "");
      } else if (p.stav === "zkusebni") {
        radek.textContent = SimteGen.t("pred.zkusebni_zbyva", { dny: dnu(p.dni_zbyva) });
      } else {
        radek.textContent = SimteGen.t("pred.skoncilo", { datum: datumCesky(p.plati_do || p.zkusebni_do) });
      }

      // --- obrazovka ---
      $("pred-kostra").hidden = true;
      $("pred-prazdno").hidden = !!p;
      $("pred-obsah").hidden = !p;
      $("pred-akce").hidden = !p;
      if (!p) return;

      // Největší věc na obrazovce je počet dní; datum je vedle něj.
      if (p.stav === "aktivni") {
        $("pred-cislo").textContent = String(p.dni_zbyva);
        $("pred-podtitulek").textContent = SimteGen.t("pred.dni_zaplaceno", { datum: datumCesky(p.plati_do) });
        $("pred-znacka").textContent = SimteGen.t("pred.znacka_aktivni");
      } else if (p.stav === "zkusebni") {
        $("pred-cislo").textContent = String(p.dni_zbyva);
        $("pred-podtitulek").textContent = SimteGen.t("pred.dni_zkusebniho", { datum: datumCesky(p.zkusebni_do) });
        $("pred-znacka").textContent = SimteGen.t("pred.znacka_zkusebni");
      } else {
        $("pred-cislo").textContent = "0";
        $("pred-podtitulek").textContent = SimteGen.t("pred.skoncilo_male",
          { datum: datumCesky(p.plati_do || p.zkusebni_do) });
        $("pred-znacka").textContent = SimteGen.t("pred.znacka_cteni");
      }
      $("pred-veta").textContent = PRED_VETY[p.stav] ? SimteGen.t(PRED_VETY[p.stav]) : "";

      const n = stav.nastaveni;
      $("pred-sad").textContent = n ? SimteGen.cislo(n.uskladneno) : "—";
      $("pred-zakazniku").textContent = n && n.zakazniku != null
        ? SimteGen.cislo(n.zakazniku) : "—";

      vykresliCenik();
    }

    // Ceník z /api/ja nese ke každému textu i anglickou podobu (*_en);
    // částka (z web/cenik.json) je v obou jazycích tatáž.
    function poJazyku(o, pole) {
      return (SimteGen.jazyk() !== "cs" && o[`${pole}_en`]) || o[pole] || "";
    }

    // „částka / firma / měsíc“ — cena a jednotka přesně ze schválení.
    function cenaVarianty(v) {
      return `${SimteGen.kc(v.cena)} / ${poJazyku(v, "jednotka")}`;
    }

    // Délky, které jde u varianty objednat: sezónní varianta jen jednu
    // sezónu (její cena je cena za sezónu), měsíční 1/3/6/12 měsíců.
    function delkyVarianty(v) {
      if (v.obdobi > 1) {
        return [{ mesice: v.obdobi, nazev: SimteGen.t("cenik.sezona", { mesice: mesicu(v.obdobi) }) }];
      }
      return stav.obdobi.map((o) => ({ ...o, nazev: poJazyku(o, "nazev") }));
    }

    function vykresliCenik() {
      const seznam = varianty();
      if (!seznam.length) return;
      const vybrana = stav.objednavka.varianta;
      $("pred-varianty").innerHTML = seznam.map((v) => `
        <button data-varianta="${bezpecne(v.klic)}" type="button"
                aria-pressed="${v.klic === vybrana}">
          ${bezpecne(poJazyku(v, "nazev"))}
        </button>`).join("");
      $("pred-varianty").querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => {
          stav.objednavka.varianta = b.dataset.varianta;
          vykresliCenik();
        }));

      const v = seznam.find((x) => x.klic === vybrana) || seznam[0];
      const delky = delkyVarianty(v);
      if (!delky.some((o) => o.mesice === stav.objednavka.mesice)) {
        const vychozi = delky.find((o) => o.vychozi) || delky[0];
        stav.objednavka.mesice = vychozi ? vychozi.mesice : v.obdobi;
      }
      $("pred-delka").innerHTML = delky.map((o) => `
        <button data-mesice="${o.mesice}" type="button"
                aria-pressed="${o.mesice === stav.objednavka.mesice}">
          ${bezpecne(o.nazev)}
        </button>`).join("");
      $("pred-delka").querySelectorAll("button").forEach((b) =>
        b.addEventListener("click", () => {
          stav.objednavka.mesice = Number(b.dataset.mesice);
          vykresliCenik();
        }));

      // Celková cena PŘED tlačítkem — cena za období × počet období, žádné
      // slevy navíc. Server počítá totéž z téhož ceníku (web/cenik.json).
      const obdobi = stav.objednavka.mesice / v.obdobi;
      stav.objednavka.cena = v.cena * obdobi;
      $("pred-cena").textContent = SimteGen.kc(stav.objednavka.cena);
      $("pred-cena-rozpis").textContent = v.obdobi > 1
        ? SimteGen.t("cenik.rozpis_sezona", { nazev: poJazyku(v, "nazev"), cena: cenaVarianty(v) })
        : SimteGen.t("cenik.rozpis", {
          nazev: poJazyku(v, "nazev"), cena: cenaVarianty(v), mesice: mesicu(stav.objednavka.mesice),
        });
      // Věta o DPH jen tehdy, když ji provozovatel v manifestu uvedl.
      // Dokud mlčí dokumenty, mlčí i appka.
      $("pred-dph").textContent = stav.cenaDph || "";
      $("pred-dph").hidden = !stav.cenaDph;
    }

    // Žádost podle § 1824a odst. 3 dává smysl jen spotřebiteli — firmě se
    // 14denní lhůta netýká, tak se jí ani nenabízí.
    $("pred-spotrebitel").addEventListener("change", () => {
      const jeSpotrebitel = $("pred-spotrebitel").checked;
      $("pred-souhlas-blok").hidden = !jeSpotrebitel;
      if (!jeSpotrebitel) $("pred-souhlas").checked = false;
    });

    async function otevriPredplatne() {
      jdi("obrazovka-predplatne");
      zprava("pred-zprava", "");
      if (!stav.predplatne) {
        $("pred-kostra").hidden = false;
        $("pred-prazdno").hidden = true;
        $("pred-obsah").hidden = true;
        $("pred-akce").hidden = true;
        await nactiUcet();
      }
      vykresliPredplatne();
      nactiObjednavkyPredplatneho();
      doplnCenik();
    }

    // Server při startu ceník nenačetl: při každém otevření obrazovky se
    // zeptá jednou znovu. Bez ceníku zůstane místo částky „—“ a věta proč.
    async function doplnCenik() {
      if (varianty().length) return;
      const { ja } = await SimteGen.kdoJsem();
      prevezmiCenik(ja);
      vykresliCenik();
      const chybi = !varianty().length;
      zprava("pred-zprava", chybi ? SimteGen.t("pred.chyba_cenik") : "", chybi);
    }

    const STAVY_OBJEDNAVKY = {
      nova: "pred.stav_nova", fakturovana: "pred.stav_fakturovana",
      zaplacena: "pred.stav_zaplacena", zrusena: "pred.stav_zrusena",
    };

    // Objednávka si nese název varianty tak, jak byl při objednání (česky);
    // anglicky ho najdeme v ceníku podle téhož názvu.
    function nazevVarianty(nazev) {
      const v = varianty().find((x) => x.nazev === nazev || x.klic === nazev);
      return v ? poJazyku(v, "nazev") : (nazev || "");
    }

    async function nactiObjednavkyPredplatneho() {
      const { ok, data } = await api("/api/objednavka", "GET");
      const seznam = $("pred-historie");
      const objednavky = (ok && data.objednavky) || [];
      if (!objednavky.length) {
        seznam.innerHTML = prazdno(SimteGen.t("pred.zadne_objednavky"));
        return;
      }
      seznam.innerHTML = objednavky.map((o) => `
        <div class="radek${o.stav === "zrusena" ? " tlumeny" : ""}">
          <span class="hlavni"><strong>${bezpecne(SimteGen.t("pred.objednavka_c", { id: String(o.id) }))}</strong>
            <span>${bezpecne(nazevVarianty(o.varianta))} · ${bezpecne(mesicu(o.mesice))}
              · ${bezpecne(STAVY_OBJEDNAVKY[o.stav] ? SimteGen.t(STAVY_OBJEDNAVKY[o.stav]) : o.stav)}</span></span>
          <span class="vpravo">${o.cena_czk ? SimteGen.kc(o.cena_czk) : ""}</span>
        </div>
        ${o.stav === "nova" ? `<div class="radek-akce jen-spravce">
          <button class="tlacitko vedlejsi pred-zrusit" data-id="${o.id}" type="button">${
            bezpecne(SimteGen.t("pred.zrusit_objednavku"))}</button>
        </div>` : ""}`).join("");

      seznam.querySelectorAll(".pred-zrusit").forEach((b) =>
        b.addEventListener("click", async () => {
          // Zrušená objednávka předplatného se obnovit nedá (vrátit by
          // znamenalo novou objednávku), proto tady otázka, ne Vrátit.
          const zrusit = await SimteGen.potvrd(SimteGen.t("pred.zrusit_otazka", { id: b.dataset.id }), {
            popis: SimteGen.t("pred.zrusit_popis"),
            ano: SimteGen.t("pred.zrusit_objednavku"), ne: SimteGen.t("pred.ponechat"),
          });
          if (!zrusit) return;
          const { ok: o, data: d } = await api(`/api/objednavka/${b.dataset.id}`,
            "POST", { akce: "zrusit" });
          if (!o) return zprava("pred-zprava", hlaska(d, NEPOVEDLO()), true);
          zprava("pred-zprava", SimteGen.t("pred.zrusena"));
          nactiObjednavkyPredplatneho();
        }));
    }

    // Počet znaků pod polem potvrzuje, že se vložené údaje vešly celé
    // (persony, build 42). 600 je MAX_FAKTURACE ve functions/api/objednavka.js;
    // maxlength tu není schválně, delší text by tiše uřízl.
    function vykresliDelkuFakturace() {
      const n = $("pred-fakturace").value.trim().length;
      $("pred-fakturace-delka").textContent = n ? SimteGen.t("pred.fakturace_delka", { n: String(n) }) : "";
    }
    $("pred-fakturace").addEventListener("input", vykresliDelkuFakturace);

    // Server odmítl částku z obrazovky: načte čerstvý ceník, nechá zvolenou
    // variantu i délku, ukáže novou cenu a vrátí hlášku. Znovu objedná až
    // zákazník dalším klepnutím.
    async function obnovCenu(data) {
      const { ja } = await SimteGen.kdoJsem();
      if (!ja.cenik || !ja.cenik.varianty.length) return SimteGen.t("chyba.cenik_nedostupny");
      const { varianta, mesice } = stav.objednavka;
      prevezmiCenik(ja); // nastaví výchozí variantu a délku
      if (varianty().some((v) => v.klic === varianta)) Object.assign(stav.objednavka, { varianta, mesice });
      vykresliCenik();
      return `${hlaska(data)} ${SimteGen.t("pred.celkem")}: ${SimteGen.kc(stav.objednavka.cena)}.`;
    }

    $("pred-objednat").addEventListener("click", async () => {
      const tlacitko = $("pred-objednat");
      const fakturace = $("pred-fakturace").value.trim();
      const spotrebitel = $("pred-spotrebitel").checked;
      if (fakturace.length < 3) {
        return zprava("pred-zprava", SimteGen.t("pred.chyba_fakturace"), true);
      }
      const seznam = varianty();
      const v = seznam.find((x) => x.klic === stav.objednavka.varianta) || seznam[0];
      if (!v) return zprava("pred-zprava", SimteGen.t("pred.chyba_cenik"), true);
      tlacitko.disabled = true;
      zprava("pred-zprava", SimteGen.t("pred.odesilame"));
      // Částku určuje server podle schváleného ceníku. cena_czk je ta, kterou
      // má zákazník na obrazovce: server ji jen porovná a při rozdílu odmítne.
      const { ok, data } = await api("/api/objednavka", "POST", {
        mesice: stav.objednavka.mesice,
        varianta: v.klic,
        cena_czk: stav.objednavka.cena,
        fakturace,
        spotrebitel,
        souhlas_zahajeni: spotrebitel && $("pred-souhlas").checked,
      });
      const chyba = data.kod === "cena_se_zmenila"
        ? await obnovCenu(data) : hlaska(data, SimteGen.t("pred.chyba_odeslat"));
      tlacitko.disabled = false;
      if (!ok) return zprava("pred-zprava", chyba, true);
      zprava("pred-zprava", SimteGen.t("pred.prijata", { id: String(data.id) }));
      $("pred-fakturace").value = "";
      vykresliDelkuFakturace();
      nactiObjednavkyPredplatneho();
    });

    $("pred-znovu").addEventListener("click", otevriPredplatne);
    $("nast-predplatne").addEventListener("click", otevriPredplatne);
    $("nast-tym").addEventListener("click", () => {
      zprava("tym-zprava", "");
      jdi("obrazovka-tym");
      nactiTym();
    });
    $("nast-ucet").addEventListener("click", () => {
      zprava("ucet-zprava", "");
      jdi("obrazovka-ucet");
      nactiSchranku();
    });
    $("pruh-predplatne").addEventListener("click", otevriPredplatne);

    // ------------------------------------------------------------- Team
    let tymRole = "mechanik";

    async function nactiTym() {
      const kontejner = $("tym-seznam");
      if (!kontejner.children.length) kontejner.innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api("/api/clenove", "GET");
      if (!ok) {
        kontejner.innerHTML = chybaHtml(SimteGen.t("tym.chyba"));
        return;
      }
      if (!data.clenove.length) {
        kontejner.innerHTML = prazdno(SimteGen.t("tym.prazdno"));
        return;
      }
      kontejner.innerHTML = data.clenove.map((c) =>
        `<div class="radek">
          <span class="hlavni"><strong>${bezpecne(c.email)}</strong>
            <span>${bezpecne(NAZVY_ROLI[c.role] || c.role)}${c.prijato ? ""
              : ` · ${bezpecne(SimteGen.t("tym.ceka"))}`}</span></span>
        </div>
        <div class="radek-akce">
          <button class="tlacitko vedlejsi tym-zmenit" data-id="${c.id}" type="button"
                  data-email="${bezpecne(c.email)}" data-role="${bezpecne(c.role)}">${
            bezpecne(SimteGen.t("tym.zmenit_roli"))}</button>
          <button class="tlacitko varovne tym-odebrat" data-id="${c.id}" type="button"
                  data-email="${bezpecne(c.email)}">${bezpecne(SimteGen.t("tym.odebrat"))}</button>
        </div>`).join("");

      kontejner.querySelectorAll(".tym-zmenit").forEach((b) =>
        b.addEventListener("click", async () => {
          const poradi = ["spravce", "mechanik", "cteni"];
          const puvodni = b.dataset.role;
          const dalsi = poradi[(poradi.indexOf(puvodni) + 1) % poradi.length];
          const zmen = (role) => api("/api/clenove", "POST",
            { akce: "zmenit", id: Number(b.dataset.id), email: b.dataset.email, role });
          const { ok: o, data: d } = await zmen(dalsi);
          if (!o) return zprava("tym-zprava", hlaska(d, NEPOVEDLO()), true);
          zprava("tym-zprava", "");
          nactiTym();
          SimteGen.vratitelne(`${b.dataset.email}: ${NAZVY_ROLI[dalsi]}`, async () => {
            const r = await zmen(puvodni);
            if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
            nactiTym();
          });
        }));

      // Odebrání hned; Vrátit kolegu přidá zpátky se stejnou rolí.
      kontejner.querySelectorAll(".tym-odebrat").forEach((b) =>
        b.addEventListener("click", async () => {
          const clen = data.clenove.find((c) => c.id === Number(b.dataset.id));
          const { ok: o, data: d } = await api("/api/clenove", "POST",
            { akce: "odebrat", id: Number(b.dataset.id) });
          if (!o) return zprava("tym-zprava", hlaska(d, NEPOVEDLO()), true);
          zprava("tym-zprava", "");
          nactiTym();
          SimteGen.vratitelne(SimteGen.t("tym.odebran", { email: b.dataset.email }), async () => {
            const r = await api("/api/clenove", "POST",
              { akce: "pridat", email: b.dataset.email, role: clen ? clen.role : "mechanik" });
            if (!r.ok) throw new Error(hlaska(r.data, NEPOVEDLO()));
            nactiTym();
          });
        }));
    }

    $("tym-role").querySelectorAll("button").forEach((b) =>
      b.addEventListener("click", () => {
        tymRole = b.dataset.role;
        chipy($("tym-role"), "role", tymRole);
      }));

    // Pozvánky do cizího servisu pro přihlášeného. Přijetí je jediná cesta,
    // jak se pozvánka stane přístupem (functions/api/clenstvi.js — vlastní
    // členství přihlášeného; správa týmu v /api/clenove je jen pro správce)
    // — nikdo jiný nikoho do svého servisu nepřesune.
    async function nactiPozvanky() {
      const blok = $("pozvanky");
      const { ok, data } = await api("/api/clenstvi", "GET");
      const pozvanky = (ok && data.pozvanky) || [];
      blok.hidden = !pozvanky.length;
      // Věta je jeden klíč s {servis}; ten nechá SimteGen.t nedosazený a název
      // servisu (údaj zákazníka) se vloží až po bezpecne(), tučně.
      const veta = (p) => bezpecne(SimteGen.t("pozvanka.text", { role: NAZVY_ROLI[p.role] || p.role }))
        .replace("{servis}", `<strong>${bezpecne(p.servis)}</strong>`);
      blok.innerHTML = pozvanky.map((p) => `
        <div class="karta">
          <p>${veta(p)}</p>
          <div class="radka">
            <button class="tlacitko vedlejsi pozvanka-prijmout" data-id="${p.id}" type="button">${
              bezpecne(SimteGen.t("pozvanka.prijmout"))}</button>
            <button class="tlacitko vedlejsi pozvanka-odmitnout" data-id="${p.id}" type="button">${
              bezpecne(SimteGen.t("pozvanka.odmitnout"))}</button>
          </div>
        </div>`).join("") + '<div id="pozvanky-zprava" class="zprava" aria-live="polite"></div>';
      blok.querySelectorAll(".pozvanka-prijmout").forEach((b) =>
        b.addEventListener("click", async () => {
          const { ok: o, data: d } = await api("/api/clenstvi", "POST",
            { akce: "prijmout", id: Number(b.dataset.id) });
          if (!o) return zprava("pozvanky-zprava", hlaska(d, SimteGen.t("pozvanka.chyba")), true);
          // Jiný servis = jiná evidence: celé načtení znovu, od Dnes.
          location.reload();
        }));
      blok.querySelectorAll(".pozvanka-odmitnout").forEach((b) =>
        b.addEventListener("click", async () => {
          const { ok: o, data: d } = await api("/api/clenstvi", "POST",
            { akce: "odmitnout", id: Number(b.dataset.id) });
          if (!o) return zprava("pozvanky-zprava", hlaska(d, NEPOVEDLO()), true);
          nactiPozvanky();
        }));
    }

    // Odejít může každý pozvaný sám — nesmí zůstat v cizím servisu jen proto,
    // že ho správce neodebere. Vrátit to sám nemůže, proto otázka.
    $("ucet-odejit").addEventListener("click", async () => {
      const odejit = await SimteGen.potvrd(SimteGen.t("ucet.odejit_otazka"), {
        popis: SimteGen.t("ucet.odejit_dusledek"),
        ano: SimteGen.t("ucet.odejit"), nebezpecne: true,
      });
      if (!odejit) return;
      const { ok, data } = await api("/api/clenstvi", "POST", { akce: "odejit" });
      if (!ok) return zprava("ucet-zprava", hlaska(data, NEPOVEDLO()), true);
      location.reload();
    });

    $("tym-pridat").addEventListener("click", async () => {
      zprava("tym-zprava", SimteGen.t("tym.pridavam"));
      const { ok, data } = await api("/api/clenove", "POST", {
        akce: "pridat", email: $("tym-email").value.trim(), role: tymRole,
      });
      if (!ok) return zprava("tym-zprava", hlaska(data, NEPOVEDLO()), true);
      $("tym-email").value = "";
      // Pozvánka platí, až ji kolega sám přijme: přihlásí se svým e-mailem
      // a na obrazovce Dnes klepne na Přijmout.
      zprava("tym-zprava", SimteGen.t("tym.pozvanka_pripravena"));
      nactiTym();
    });

    $("nast-ukazka-naplnit").addEventListener("click", async () => {
      zprava("ucet-zprava", SimteGen.t("ukazka.plnim"));
      if (await naplnUkazku("ucet-zprava")) zprava("ucet-zprava", "");
    });

    // Vaše skutečné záznamy zůstanou; Vrátit ukázku nahraje znovu.
    $("nast-ukazka-smazat").addEventListener("click", () => smazUkazku("ucet-zprava", false));

    $("stahnout-data").addEventListener("click", () => {
      location.href = "/api/ucet/export";
      zprava("ucet-zprava", SimteGen.t("ucet.stahujeme"));
    });

    // ------------------------------------------------------------ Schránka
    // Zpráva pro nás a vlastní hlášení se stavem a odpovědí. Endpoint
    // /api/hlaseni je ze šablony a předplatné nehlídá: napsat nám a přečíst
    // odpověď jde vždy. Text zákazníka i odpověď jdou do stránky jen přes
    // textContent.
    const STAVY_HLASENI = ["nove", "vyrizuje_se", "vyrizeno", "odlozeno"];

    function radekHlaseni(h) {
      const radek = document.createElement("div");
      radek.className = "radek";
      const hlavni = document.createElement("span");
      hlavni.className = "hlavni";
      const text = document.createElement("strong");
      text.textContent = h.text;
      const kdy = document.createElement("span");
      kdy.textContent = SimteGen.datum(h.vytvoreno, { dny: true });
      hlavni.append(text, kdy);
      if (h.odpoved) {
        const odpoved = document.createElement("span");
        odpoved.className = "schranka-odpoved";
        odpoved.textContent = SimteGen.t("schranka.odpoved", { odpoved: h.odpoved });
        hlavni.append(odpoved);
      }
      const stavHlaseni = document.createElement("span");
      stavHlaseni.className = "vpravo";
      stavHlaseni.textContent = SimteGen.t(`schranka.stav.${STAVY_HLASENI.includes(h.stav) ? h.stav : "nove"}`);
      radek.append(hlavni, stavHlaseni);
      return radek;
    }

    async function nactiSchranku() {
      const seznam = $("schranka-seznam");
      if (!seznam.children.length) seznam.innerHTML = KOSTRA_SEZNAMU;
      const { ok, data } = await api("/api/hlaseni", "GET").catch(() => ({ ok: false, data: {} }));
      if (!ok) {
        seznam.innerHTML = chybaHtml(SimteGen.t("schranka.chyba"));
        return;
      }
      const hlaseni = Array.isArray(data.hlaseni) ? data.hlaseni : [];
      if (!hlaseni.length) {
        seznam.innerHTML = prazdno(SimteGen.t("schranka.prazdno"));
        return;
      }
      seznam.replaceChildren(...hlaseni.map(radekHlaseni));
    }

    $("schranka-odeslat").addEventListener("click", async () => {
      const pole = $("schranka-text");
      const text = pole.value.trim();
      if (text.length < 3) {
        zprava("schranka-zprava", SimteGen.t("schranka.kratka"), true);
        pole.focus();
        return;
      }
      const tlacitko = $("schranka-odeslat");
      tlacitko.disabled = true;
      zprava("schranka-zprava", SimteGen.t("obecne.odesilam"));
      const { ok, data } = await api("/api/hlaseni", "POST", { text })
        .catch(() => ({ ok: false, data: {} }));
      tlacitko.disabled = false;
      if (!ok) {
        zprava("schranka-zprava", hlaska(data,
          `${SimteGen.t("schranka.chyba_odeslat")} ${SimteGen.t("chyba.pripojeni")}`), true);
        return;
      }
      pole.value = "";
      zprava("schranka-zprava", SimteGen.t("schranka.odeslano"));
      nactiSchranku();
    });

    $("odhlasit").addEventListener("click", async () => {
      await api("/api/odhlaseni", "POST");
      document.body.classList.remove("prihlasen");
      obnov();
    });

    $("smazat-ucet").addEventListener("click", async () => {
      // Jediná věc v appce, kterou vrátit nejde: proto otázka, červené
      // tlačítko a fokus na Zrušit (Enter nic nesmaže).
      const smazat = await SimteGen.potvrd(SimteGen.t("ucet.smazat_otazka"), {
        popis: SimteGen.t("ucet.smazat_dusledek"),
        ano: SimteGen.t("ucet.smazat_kratce"), nebezpecne: true,
      });
      if (!smazat) return;
      const { ok, data } = await api("/api/ucet/smazat", "POST");
      if (!ok) return zprava("ucet-zprava", hlaska(data, SimteGen.t("ucet.chyba_smazat")), true);
      document.body.classList.remove("prihlasen");
      obnov();
    });

    // --------------------------------------------------------- Walkthrough
    // Osm krátkých karet o tom, kde co je. Otevírá je jen zákazník: z prázdného
    // stavu Dnes, dokud je účet neviděl (příznak je na účtu, ne v prohlížeči —
    // db/migrace/0003_navod.sql), a kdykoli z Nastavení.
    // Karta návodu = titulek a odstavce, všechno klíče ve slovníku
    // (navod.N.titulek, navod.N.1 …).
    const NAVOD = [
      { titulek: "navod.1.titulek", text: ["navod.1.1", "navod.1.2"] },
      { titulek: "navod.2.titulek", text: ["navod.2.1", "navod.2.2"] },
      { titulek: "navod.3.titulek", text: ["navod.3.1", "navod.3.2"] },
      { titulek: "navod.4.titulek", text: ["navod.4.1", "navod.4.2"] },
      { titulek: "navod.5.titulek", text: ["navod.5.1", "navod.5.2"] },
      { titulek: "navod.6.titulek", text: ["navod.6.1", "navod.6.2"] },
      { titulek: "navod.7.titulek", text: ["navod.7.1", "navod.7.2"] },
      { titulek: "navod.8.titulek", text: ["navod.8.1", "navod.8.2", "navod.8.3"] },
    ];

    let navodKrok = 0;

    function vykresliNavod() {
      const k = NAVOD[navodKrok];
      $("navod-krok").textContent = SimteGen.t("navod.krok", { krok: navodKrok + 1, celkem: NAVOD.length });
      $("navod-titulek").textContent = SimteGen.t(k.titulek);
      $("navod-text").innerHTML = k.text.map((t) => `<p>${bezpecne(SimteGen.t(t))}</p>`).join("");
      $("navod-tecky").innerHTML = NAVOD.map((_, i) =>
        `<span class="${i <= navodKrok ? "hotovo" : ""}"></span>`).join("");
      $("navod-zpet").hidden = navodKrok === 0;
      $("navod-dal").textContent = SimteGen.t(navodKrok === NAVOD.length - 1
        ? "navod.jdeme" : "obecne.pokracovat");
      $("navod").scrollTop = 0;
    }

    function ukazNavod() {
      navodKrok = 0;
      vykresliNavod();
      $("navod-pozadi").hidden = false;
      $("navod").hidden = false;
      $("navod-dal").focus();
    }

    async function zavriNavod() {
      $("navod").hidden = true;
      $("navod-pozadi").hidden = true;
      $("dnes-navod").hidden = true;
      // Remembered server-side, so the tour is not offered again on the next
      // device the shop logs in from.
      if (stav.nastaveni && !stav.nastaveni.navod_viden) {
        stav.nastaveni.navod_viden = 1;
        await api("/api/navod", "POST");
      }
    }

    $("navod-dal").addEventListener("click", () => {
      if (navodKrok >= NAVOD.length - 1) return zavriNavod();
      navodKrok += 1;
      vykresliNavod();
    });
    $("navod-zpet").addEventListener("click", () => {
      navodKrok = Math.max(0, navodKrok - 1);
      vykresliNavod();
    });
    $("navod-preskocit").addEventListener("click", () => zavriNavod());
    $("navod-pozadi").addEventListener("click", () => zavriNavod());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("navod").hidden) zavriNavod();
    });
    $("nast-navod").addEventListener("click", () => ukazNavod());
    $("dnes-navod").addEventListener("click", () => ukazNavod());

    // ------------------------------------------------------------- Login
    // Odeslání odkazu, tarif na úvodu, návrat po přihlášení a první
    // obrazovka po přihlášení jsou ve web/prihlaseni.js (build 18).

    // ------------------------------------------------------------- Jazyk
    // Build 16: jazyk se volí sám. Stránku vybírá simtegen.js (?jazyk=
    // v adrese, ruční volba v tomto prohlížeči, jinak jazyk telefonu;
    // slovenština = čeština). Ručně se mění jen řádkem „Jazyk“ v Účtu
    // (data-prepinac-jazyka). Přihlášenému se ruční volba uloží i k účtu
    // (/api/predvolby, tabulka predvolby), aby platila na všech jeho
    // zařízeních. /api/jazyk patří šabloně: ta si podle jazyka stránky sama
    // pamatuje jazyk pro pozdější e-maily (uzivatele.jazyk).
    // Kdo nikdy nevolil (null), tomu zůstává automatika — nic se nevnucuje.
    //
    // Značky v adrese pro jedno nové načtení: srovnání s účtem (hodnota =
    // jazyk stránky před ním) a přepnutí v Účtu (hodnota = jazyk, do kterého
    // vede Vrátit). Hned po načtení zmizí.
    const ZNACKA_Z_UCTU = "jazyk-z-uctu";
    const ZNACKA_PREPNUTO = "jazyk-zmenen";

    // Co v patičce nepřeloží šablona: odkaz na nápovědu (nesmí mít data-t,
    // hlídá ho vykresli_napovedu.py) a anglická smlouva o zpracování.
    // Nápověda dostane jazyk v adrese: ?jazyk= platí jen pro jednu stránku
    // a v českém prohlížeči by se jinak otevřela česky.
    function vykresliJazyk() {
      if (SimteGen.jazyk() === "cs") return;
      const napoveda = $("pat-napoveda").firstElementChild;
      napoveda.textContent = SimteGen.t("pat.napoveda");
      napoveda.href = "napoveda.html?jazyk=en";
      $("pat-smlouva").href = "data-processing-agreement.html";
    }
    vykresliJazyk();

    async function ulozJazykNaUcet(jazyk) {
      const { ok } = await api("/api/predvolby", "POST", { jazyk }).catch(() => ({ ok: false }));
      return ok;
    }

    // Přihlášenému se volba nejdřív uloží na účet; když to nejde, jazyk se
    // nepřepne — jinak by ho příští otevření vrátilo podle účtu zpátky.
    // Vrací true, když se stránka přepíná (načte se znovu).
    async function zvolJazyk(jazyk, zpravaId, zUctu) {
      if (document.body.classList.contains("prihlasen") && !await ulozJazykNaUcet(jazyk)) {
        if (zpravaId) zprava(zpravaId, SimteGen.t("jazyk.chyba"), true);
        return false;
      }
      if (zUctu) {
        // Stránka se načte znovu (simtegen.js); značka ji vrátí do Účtu
        // a nabídne Vrátit do jazyka, který byl předtím.
        const adresa = new URL(location.href);
        adresa.searchParams.set(ZNACKA_PREPNUTO, SimteGen.jazyk());
        history.replaceState(history.state, "", adresa.toString());
      }
      SimteGen.nastavJazyk(jazyk);
      return true;
    }

    // Řádek „Jazyk“ v Účtu kreslí simtegen.js jako výběr a sám by stránku
    // hned načetl znovu. Volbu proto zachytíme dřív (fáze zachycení) a
    // pošleme ji cestou zvolJazyk: uložit k účtu, pak přepnout. Když se
    // uložit nepodaří, výběr se vrátí a pod řádkem je chyba.
    document.addEventListener("change", (e) => {
      const volba = e.target && e.target.closest && e.target.closest("[data-prepinac-jazyka] select");
      if (!volba) return;
      e.stopImmediatePropagation();
      const jazyk = volba.value;
      if (jazyk === SimteGen.jazyk()) return;
      zprava("ucet-jazyk-zprava", "");
      zvolJazyk(jazyk, "ucet-jazyk-zprava", true).then((prepnuto) => {
        if (!prepnuto) volba.value = SimteGen.jazyk();
      });
    }, true);

    // Po přepnutí v Účtu: zpět do Účtu a Vrátit. Vrací true, když se
    // obrazovka otevřela tady.
    function poPrepnutiJazyka() {
      const adresa = new URL(location.href);
      const predtim = adresa.searchParams.get(ZNACKA_PREPNUTO);
      if (!predtim) return false;
      adresa.searchParams.delete(ZNACKA_PREPNUTO);
      history.replaceState({ obrazovka: "obrazovka-ucet", uroven: 0 }, "", adresa.toString());
      stav.predObrazovkou = "obrazovka-nastaveni";
      ukaz("obrazovka-ucet");
      nactiSchranku();
      if (predtim !== SimteGen.jazyk() && (predtim === "cs" || predtim === "en")) {
        SimteGen.vratitelne(SimteGen.t("jazyk.ulozeno"), () => zvolJazyk(predtim, null, true));
      }
      return true;
    }

    // Po přihlášení rozhoduje volba uložená k účtu, je-li nějaká. Bez volby
    // (null) zůstává jazyk, který stránka vybrala sama. Vrací true, když se
    // stránka právě načítá znovu (pak už se nic nevykresluje).
    function srovnejJazyk(volba) {
      const adresa = new URL(location.href);
      if (adresa.searchParams.has(ZNACKA_Z_UCTU)) {
        // Druhé načtení po srovnání: značka z adresy pryč a dál nic. Kdyby
        // prohlížeč volbu neuložil, stránka by se jinak načítala dokola.
        adresa.searchParams.delete(ZNACKA_Z_UCTU);
        history.replaceState(history.state, "", adresa.toString());
        return false;
      }
      // Odkaz s ?jazyk= (i kontrola v CI) platí, jak je napsaný.
      if (adresa.searchParams.has("jazyk")) return false;
      if (volba !== "cs" && volba !== "en") return false;
      if (volba === SimteGen.jazyk()) return false;
      adresa.searchParams.set(ZNACKA_Z_UCTU, SimteGen.jazyk());
      history.replaceState(history.state, "", adresa.toString());
      SimteGen.nastavJazyk(volba);
      return true;
    }

    // ------------------------------------------------------------- Bootstrap
    // Start (zapisNavstevu, obnov) je v index.html, první obrazovka po
    // přihlášení v prihlaseni.js (poPrihlaseni).
    async function nactiUcet() {
      const { ok, data } = await api("/api/nastaveni", "GET");
      if (ok) {
        stav.nastaveni = data;
        if (data.predplatne) stav.predplatne = data.predplatne;
      }
      return ok;
    }

    function prevezmiCenik(data) {
      if (!data) return;
      // Prázdný ceník (server ho teď nenačetl) nepřepíše ten už načtený.
      if (data.cenik && data.cenik.varianty.length) stav.cenik = data.cenik;
      if (data.obdobi) stav.obdobi = data.obdobi;
      if (data.zkusebni_dni) stav.zkusebniDni = data.zkusebni_dni;
      if (typeof data.cena_dph === "string") stav.cenaDph = data.cena_dph;
      const vychozi = varianty().find((v) => v.vychozi) || varianty()[0];
      if (vychozi) stav.objednavka.varianta = vychozi.klic;
      const vychoziObdobi = stav.obdobi.find((o) => o.vychozi);
      if (vychoziObdobi) stav.objednavka.mesice = vychoziObdobi.mesice;
    }
