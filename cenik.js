// Varianty předplatného: názvy, období a popisy. ČÁSTKY TU NEJSOU — jediné
// místo s cenou je web/cenik.json (píše ho SimteGen podle schválení majitele).
//
// Úvodní obrazovka si cenu bere z cenik.json sama (data-cena). Obrazovka
// Předplatné (přes /api/ja) i objednávka na serveru ji dostanou odtud
// z nactiCenik(), takže po změně ceny ukážou všechna tři místa totéž.
// Náhradní částka tu není schválně: bez ceníku se neobjednává.
//
// Leží v kořeni vedle spolecne.js a predplatne.js: cokoli pod functions/ je
// kandidát na routu.
//
// Appka ukazuje cenu a za ní `jednotka` doslova ze schválení, u Standardu
// i to, co obsahuje. Ceny jsou za celou provozovnu, ne za mechanika. Varianta
// má `obdobi` — kolik měsíců pokryje jedna platba (měsíc, nebo sezóna =
// 6 měsíců). Celková cena fakturační objednávky je prostý násobek počtu
// období — žádné slevy, žádné dopočty, protože objednávka zavazující
// k platbě musí ukázat částku, která pak přijde na faktuře.
//
// V aplikaci z Google Play se platí přes Google Play; ceny tam nastavuje
// majitel v Play Console a musí sedět s web/cenik.json (README, Google Play).
// `v_aplikaci: true` = varianta jde koupit přes Google Play (šablona zná jen
// produkt predplatne_mesic = Standard). Ostatní varianty aplikace z Google
// Play neukazuje ani v ceníku na úvodu: nabídka, kterou tam nejde zaplatit,
// by ukazovala k placení jinde.
//
// `*_en` je tentýž text anglicky pro pracovníky, kteří si v aplikaci zvolili
// angličtinu (build 15). Částky se nepřekládají ani nepřepočítávají — cena je
// pořád v Kč, jen slova kolem ní mluví jazykem obrazovky.

const VARIANTY = [
  {
    klic: "standard",
    nazev: "Standard",
    nazev_en: "Standard",
    jednotka: "firma / měsíc",
    jednotka_en: "business / month",
    obdobi: 1,
    vychozi: true,
    v_aplikaci: true,
    popis: "Evidence uskladněných pneu s tiskem štítků (vlastní tiskárna "
      + "štítků), objednávkový kalendář s připomínkou pro mechanika, "
      + "neomezený počet záznamů, 1–2 přihlášení. Kredit na štítky nad "
      + "rámec běžné spotřeby se dokupuje zvlášť.",
    popis_en: "Records of stored tyres with label printing (your own label "
      + "printer), a booking calendar with a reminder for the mechanic, "
      + "unlimited records, 1–2 sign-ins. Label credit beyond normal use is "
      + "bought separately.",
  },
  {
    klic: "sezona",
    nazev: "Sezónní vstup",
    nazev_en: "Season pass",
    jednotka: "sezóna (6 měsíců)",
    jednotka_en: "season (6 months)",
    obdobi: 6,
    popis: "",
    popis_en: "",
  },
  {
    klic: "vetsi",
    nazev: "Větší provozovna",
    nazev_en: "Larger workshop",
    jednotka: "firma / měsíc",
    jednotka_en: "business / month",
    obdobi: 1,
    popis: "",
    popis_en: "",
  },
];

// Nabízené délky fakturační objednávky u měsíčních variant. Šest měsíců je
// sezóna (kola leží v regálu od přezutí k přezutí), dvanáct je celý rok —
// na obojím stojí druhý nákup. Sezónní vstup se objednává po jedné sezóně
// (viz delkyVarianty).
export const OBDOBI = [
  { mesice: 1, nazev: "1 měsíc", nazev_en: "1 month" },
  { mesice: 3, nazev: "3 měsíce", nazev_en: "3 months" },
  { mesice: 6, nazev: "6 měsíců", nazev_en: "6 months", vychozi: true },
  { mesice: 12, nazev: "12 měsíců", nazev_en: "12 months" },
];

// Zrcadlí klíč `cena_dph` v data-manifest.json, odkud ho generátor píše do
// obchodních podmínek. Dokud je prázdný, appka o DPH MLČÍ: odkazovat
// u zavazujícího tlačítka na dokument, který daňový režim neuvádí, je horší
// než neříct nic. Majitel mění obě místa najednou.
export const CENA_DPH = "";

export function variantaPodleKlice(klic) {
  const hledany = String(klic || "").trim();
  return VARIANTY.find((v) => v.klic === hledany) || null;
}

// Cena varianty v Kč z položek web/cenik.json: Standard je položka
// „doporuceni“, ostatní se hledají podle shodného názvu. null, když položka
// chybí, nemá celou kladnou částku nebo platí na jiné období než varianta
// (násobek období by pak dal špatnou celkovou cenu).
function cenaZCeniku(polozky, varianta) {
  const polozka = polozky.find((p) => p && (varianta.klic === "standard"
    ? p.id === "doporuceni" : p.nazev === varianta.nazev));
  if (!polozka || (polozka.mesicu !== undefined && polozka.mesicu !== varianta.obdobi)) return null;
  const cena = Number(polozka.ceny && polozka.ceny.CZK);
  return Number.isInteger(cena) && cena > 0 ? cena : null;
}

// Ceník pro /api/ja a objednávku: {mena, varianty} jen s variantami, které
// mají ve web/cenik.json platnou cenu. null = ceník nejde načíst.
export async function nactiCenik(env, request) {
  try {
    const odpoved = await env.ASSETS.fetch(new URL("/cenik.json", request.url));
    if (!odpoved.ok) return null;
    const { polozky } = await odpoved.json();
    const varianty = VARIANTY.map((v) => {
      const { klic, nazev, nazev_en, ...zbytek } = v;
      return { klic, nazev, nazev_en, cena: cenaZCeniku(polozky, v), ...zbytek };
    });
    return { mena: "Kč", varianty: varianty.filter((v) => v.cena !== null) };
  } catch {
    return null;
  }
}

// Délky (v měsících), které jde u varianty objednat: měsíční varianta
// 1/3/6/12, sezónní jen jednu sezónu — její cena je cena za sezónu a nic
// se z ní nedopočítává.
function delkyVarianty(varianta) {
  if (varianta.obdobi > 1) return [varianta.obdobi];
  return OBDOBI.map((o) => o.mesice);
}

// Celková částka objednávky: cena za období × počet období. null, když
// délka k variantě nepatří. Varianta musí být z nactiCenik (nese cenu).
export function cenaObjednavky(varianta, mesice) {
  if (!delkyVarianty(varianta).includes(mesice)) return null;
  return varianta.cena * (mesice / varianta.obdobi);
}
