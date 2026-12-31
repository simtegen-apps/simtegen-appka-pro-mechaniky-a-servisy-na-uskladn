// Pneusklad — kroky přihlášení (build 18).
//
// Revize produktu (pokus „Oprava přihlášení a vstupu z Google Play“) viděla
// za 7 dní 8 chyb skriptu na obrazovce přihlášení a 2 na načítání, skoro
// všechny jako „jine“. Příčiny v kódu buildu 17:
//  - celý skript byl inline v index.html, takže počítadlo chyb neznalo
//    soubor ani řádek (teď pneusklad.js a tento soubor);
//  - odeslání odkazu při slabém signálu skončilo odmítnutým promisem:
//    zpráva visela na „Odesílám…“ a tlačítko šlo stisknout znovu (i Enter
//    s klepnutím naráz) — každé stisknutí další e-mail, po třech za hodinu
//    „Příliš mnoho pokusů“;
//  - výpadek sítě mezi /api/ja a nastavením nechal aplikaci navždy na
//    kostře Načítání;
//  - kdo potvrdil odkaz z e-mailu v prohlížeči nebo v jiné kartě a vrátil se
//    do aplikace, zůstal na přihlášení a žádal o další odkaz;
//  - systémové Zpět odhlášenému otevřelo Dnes.
//
// Každý krok je vlastní funkce, aby řádek v počítadle chyb
// („prihlaseni.js:řádek“) řekl, který krok selhal. Kdo je přihlášený, se
// zjišťuje jen přes SimteGen.kdoJsem(). Klasický skript: sdílí globální
// rozsah s pneusklad.js (api, stav, ukaz, $…) a se startem v index.html
// (obnov, zapisNavstevu).
"use strict";

// --------------------------------------------------------- Nečekaná chyba
// Šablona počítá odmítnutý promise vždy jako „jine“ (simtegen.js,
// unhandledrejection). Vyhozená znovu mimo promise se započítá jako chyba
// skriptu s místem — v Chromu (i v aplikaci z Google Play) s řádkem, kde
// vznikla, jinde aspoň s tímto souborem. Výpadek sítě sem nepatří: ten
// kroky obslouží samy a zákazník vidí, co dělat.
function ohlasChybu(chyba) {
  setTimeout(() => { throw chyba; }, 0);
}

// --------------------------------------------- Krok 1: odeslání odkazu
let odkazSeOdesila = false;
// Odkaz z této stránky opravdu odešel: jen pak má smysl po návratu zjišťovat,
// jestli se zákazník mezitím přihlásil (krok 5).
let odkazOdeslan = false;

async function posliOdkaz() {
  // Enter s klepnutím naráz nebo netrpělivé druhé klepnutí: jeden odkaz.
  if (odkazSeOdesila) return;
  odkazSeOdesila = true;
  const el = $("prihlaseni-zprava");
  const tlacitko = $("poslat-odkaz");
  tlacitko.disabled = true;
  tlacitko.setAttribute("aria-busy", "true");
  el.className = "zprava";
  el.textContent = SimteGen.t("obecne.odesilam");
  let odpoved = null;
  try {
    odpoved = await api("/api/prihlaseni", "POST", { email: $("email").value });
  } catch {
    // Síť vypadla, požadavek nedoběhl. Dřív odmítnutý promise a věčné
    // „Odesílám…“; teď věta pod polem a tlačítko jde stisknout znovu.
    odpoved = null;
  } finally {
    odkazSeOdesila = false;
    tlacitko.disabled = false;
    tlacitko.removeAttribute("aria-busy");
  }
  if (!odpoved) {
    el.className = "zprava chyba";
    el.textContent = SimteGen.t("obecne.nepovedlo_znovu");
    return;
  }
  const { ok, data } = odpoved;
  if (!ok) {
    el.className = "zprava chyba";
    el.textContent = hlaska(data, SimteGen.t("obecne.nepovedlo_znovu"));
    return;
  }
  odkazOdeslan = true;
  if (data.odkaz) {
    // Development deployments hand the link back instead of e-mailing it.
    el.textContent = "";
    const a = document.createElement("a");
    a.href = data.odkaz;
    a.textContent = SimteGen.t("uvod.vyvojovy_rezim");
    el.appendChild(a);
    return;
  }
  el.textContent = SimteGen.t("uvod.odeslano");
  // Přihlašovací e-mail umí i anglicky, ale stránka po odkazu
  // (/api/overeni) je jen česky: anglickému čtenáři předem řekneme, na
  // které české tlačítko klepnout.
  if (SimteGen.jazyk() !== "cs") {
    const ceskeTlacitko = document.createElement("span");
    ceskeTlacitko.lang = "cs";
    ceskeTlacitko.textContent = "„Přihlásit se“";
    el.append(` ${SimteGen.t("uvod.email_cesky")} `, ceskeTlacitko, ` ${SimteGen.t("uvod.email_cesky_konec")}`);
  }
}

$("poslat-odkaz").addEventListener("click", () => {
  posliOdkaz().catch(ohlasChybu);
});
$("email").addEventListener("keydown", (e) => {
  if (e.key === "Enter") posliOdkaz().catch(ohlasChybu);
});

// ------------------------------------------- Krok 2: tarif na úvodu
// Tarif na úvodní obrazovce: jeden, který jde koupit (položka
// „doporuceni“ = Standard ve schváleném web/cenik.json, koupíte ho i přes
// Google Play). Částku a jednotku v měně podle země doplní simtegen.js
// (data-cena); tady jen název, věta o zkušebním období a viditelnost
// karty. Dokud ceník nedorazí, stojí na místě kostra; bez ceníku karta
// zůstane skrytá — nikdy prázdný rám. Bez věty o způsobu platby:
// v aplikaci z Google Play se platí přes Google Play.
function vykresliUvod() {
  SimteGen.cenik().then((c) => {
    $("uvod-cena-kostra").hidden = true;
    const tarif = c && Array.isArray(c.polozky) && c.polozky.find((p) => p.id === "doporuceni");
    if (!tarif) return;
    $("uvod-tarif").textContent = tarif.nazev || "";
    const dny = Number(c.zkusebni_dni) || stav.zkusebniDni;
    $("uvod-zkusebni").textContent = dny ? SimteGen.t("uvod.zkusebni", { dny: dnu(dny) }) : "";
    $("uvod-cena").hidden = false;
  }).catch(() => { $("uvod-cena-kostra").hidden = true; });
}
vykresliUvod();

// ------------------------------------------------ Krok 3: zpět na úvod
// Odhlášený (nebo nikdy nepřihlášený) dostane úvod s přihlášením. Kdo na
// něm už je (Zkusit znovu, odhlášení z jiné karty), tomu se obrazovka znovu
// neukazuje: ukaz() by stránku posunul nahoru a věta pod polem („odkaz
// najdete v e-mailu“) by zmizela z očí.
function naUvod() {
  document.body.classList.remove("prihlasen");
  if (!$("obrazovka-prihlaseni").classList.contains("aktivni")) ukaz("obrazovka-prihlaseni");
}

// ------------------------------- Krok 4: první obrazovka po přihlášení
// Vykreslení, které otevření první obrazovky nesmí zastavit (recenze buildu
// 18: start, který spadl ve vykreslení předplatného nebo nastavení, nechal
// Dnes na „—“). Chyba se ohlásí počítadlu se souborem a řádkem a start
// pokračuje; volající dostane zálohu.
function zkus(krok, zaloha) {
  try {
    return krok();
  } catch (chyba) {
    ohlasChybu(chyba);
    return zaloha;
  }
}

// Volá ji start (obnov v index.html), když /api/ja řekne „prihlasen“.
// Vrací, kde to skončilo: „prihlasen“, „odhlasen“ (relace mezitím skončila)
// nebo „offline“ (síť vypadla) — o úvodu a pruhu „Zkusit znovu“ rozhodne
// obnov.
async function poPrihlaseni(ja) {
  document.body.classList.add("prihlasen");
  // Předplatné jede s /api/ja, takže režim čtení platí od prvního
  // vykreslení a ne až po dotazu na nastavení.
  if (ja.predplatne) stav.predplatne = ja.predplatne;
  zkus(vykresliPredplatne);
  // Jazyk účtu se zjišťuje souběžně s nastavením a dřív, než zmizí
  // načítání — anglický mechanik tak neuvidí probliknout češtinu.
  let ucetNacten = false;
  let volba = { ok: false, data: {} };
  try {
    [ucetNacten, volba] = await Promise.all([
      nactiUcet(),
      api("/api/predvolby", "GET").catch(() => ({ ok: false, data: {} })),
    ]);
  } catch {
    // Síť vypadla mezi /api/ja a nastavením. Dřív odmítnutý promise
    // a navždy kostra Načítání; teď pruh „Zkusit znovu“.
    return "offline";
  }
  if (!ucetNacten) {
    // Nastavení nepřišlo: relace mezitím skončila → úvod, výpadek → pruh
    // „Zkusit znovu“. Jinak (chyba serveru) dál bez nastavení jako dřív.
    const { stav: spojeni } = await SimteGen.kdoJsem();
    if (spojeni !== "prihlasen") return spojeni;
  }
  if (volba.ok && zkus(() => srovnejJazyk(volba.data.jazyk), false)) return "prihlasen";
  zkus(vykresliNastaveni);
  if (zkus(poPrepnutiJazyka, false)) return "prihlasen";
  const aktivni = document.querySelector(".obrazovka.aktivni");
  // Po výpadku spojení zůstává obrazovka, na které mechanik byl.
  // Build 23 (recenze: start skončil chybou a Dnes zůstala na „—“): i obnova
  // obrazovky a přepnutí na Dnes jdou přes zkus() — chyba se ohlásí
  // počítadlu se souborem a řádkem, ale data Dnes se načtou vždy.
  if (aktivni && aktivni.id !== "obrazovka-nacitani" && aktivni.id !== "obrazovka-prihlaseni") {
    zkus(obnovAktivni);
    return "prihlasen";
  }
  history.replaceState({ obrazovka: "obrazovka-dnes" }, "");
  zkus(() => ukaz("obrazovka-dnes"));
  nactiDnes();
  nactiPozvanky();
  // Build 41 (persony): návod se sám neotevírá. Na telefonu zakryl menu
  // i pruhy šablony dřív, než zákazník stihl cokoli udělat. Nabízí ho
  // prázdný stav Dnes a Nastavení.
  return "prihlasen";
}

// ------------------------------------ Krok 5: návrat po přihlášení
// Odkaz z e-mailu se často potvrdí jinde: Gmail ho otevře v Chromu (ten
// sdílí přihlášení s aplikací z Google Play), na počítači v nové kartě.
// Původní karta nebo aplikace dřív zůstala na přihlášení a zákazník si řekl
// o další odkaz. Teď se při návratu (karta je zase vidět, stránka se vrátila
// z mezipaměti, okno je zase aktivní) jednou zeptá, kdo je přihlášený,
// a přihlášenému načte aplikaci znovu — start ho otevře na Dnes, u nového
// účtu s prázdným stavem. Nové načtení, ne jen překreslení:
// i šablona (pruhy, koncepty formulářů) pak ví, čí účet to je.
// Žádné opakované dotazování; odhlášený nebo bez signálu zůstává na úvodu.
// Focus a visibilitychange přijdou při návratu obvykle obě: dotaz běží jen
// jeden, a ne souběžně se startem (obnovBezi v index.html; typeof proto,
// že start se načítá až po tomto souboru).
// Jen po odeslaném odkazu (oprava po výhradě majitele): „Vyzkoušet ukázku“
// (play.js) si na úvodu sama založí účet s relací a pak desítky vteřin
// zakládá ukázková data. Kontrola návratu by v tu chvíli zjistila
// „přihlášen“ a stránku znovu načetla uprostřed zakládání — ukázkový účet
// zůstal bez sad a objednávek („—“, prázdný sklad i objednávky).
let navratBezi = false;

function zkontrolujNavrat() {
  if (!odkazOdeslan) return;
  if (navratBezi || document.visibilityState === "hidden") return;
  if (typeof obnovBezi !== "undefined" && obnovBezi) return;
  if (document.body.classList.contains("prihlasen")) return;
  const uvod = $("obrazovka-prihlaseni");
  if (!uvod || !uvod.classList.contains("aktivni")) return;
  navratBezi = true;
  SimteGen.kdoJsem().then(({ stav: spojeni }) => {
    if (spojeni === "prihlasen") location.reload();
  }).catch(ohlasChybu).finally(() => { navratBezi = false; });
}

document.addEventListener("visibilitychange", zkontrolujNavrat);
window.addEventListener("focus", zkontrolujNavrat);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) zkontrolujNavrat();
});

// ------------------------------------ Krok 6: Zpět bez přihlášení
// pushState with no URL change: the login redirect lands on "/" and a hash
// router would fight it. Back pops to the previous screen. Odhlášený (úvod,
// načítání) dřív dostal Dnes — obrazovku bez účtu, ze které žádná cesta
// nevedla. Teď zůstane, kde je.
// Build 41 (persony): obrazovky se seznamem se po Zpět načtou znovu. Dřív
// Dnes po uložení první sady dál tvrdila „Zapište první uskladněnou sadu“
// a hledání na ní chybělo. Nastavení ne: přepsalo by rozepsaná pole.
const PO_ZPET_NACIST = ["obrazovka-dnes", "obrazovka-sklad",
                        "obrazovka-objednavky", "obrazovka-zakaznici"];

window.addEventListener("popstate", (e) => {
  if (!document.body.classList.contains("prihlasen")) return;
  const chtena = (e.state && e.state.obrazovka) || stav.predObrazovkou;
  const cil = document.getElementById(chtena) ? chtena : "obrazovka-dnes";
  ukaz(cil);
  if (PO_ZPET_NACIST.includes(cil)) nactiHlavni(cil);
});
