# Pomocník AI v produktu (modul AI SimteGenu)

Tenhle soubor i `ai.js`, `functions/api/ai/*`, `functions/api/ai-stav.js`
a `web/ai.js` jsou z modulu AI — NEUPRAVUJ je, stavba je obnoví. Modul
dostane jen produkt, kterému AI schválil majitel.

## Pravidla

1. **AI jen přes `SimteGen.ai`** (stránka) a `/api/ai/navrh` (server).
   Žádné volání poskytovatele AI napřímo, žádný klíč k modelům v kódu —
   bezpečnostní kontrola v CI to odmítne.
2. **Každá funkce je v `web/ai-funkce.json`**:
   ```json
   { "import_pneu": {
       "nazev": "Načíst ze seznamu", "nazev_en": "Import from a list",
       "ucel": "Rozděl vložený seznam pneumatik do polí: rozměr, počet kusů, sezóna.",
       "schema": { "pole": {
           "rozmer": { "typ": "text", "max": 20, "povinne": true },
           "kusu":   { "typ": "cele", "min": 1, "max": 8 },
           "sezona": { "typ": "vyber", "hodnoty": ["letni", "zimni", "celorocni"] } },
         "seznam": 50 } } }
   ```
   Jméno funkce `^[a-z][a-z0-9_]{0,39}$`, `ucel` do 300 znaků, nejvýš 20
   polí, typy `text` (max ≤ 2000), `cislo`, `cele`, `ano_ne`, `vyber`
   (≤ 50 hodnot), volitelně `seznam` (≤ 200 řádků). Brána odpověď, která
   na schéma nesedí, nevrátí.
   **Každá funkce má `hodnoceni`**: aspoň 3 VYMYŠLENÉ případy se známým
   výsledkem (žádná skutečná osoba, firma ani adresa — soubor je veřejný),
   u produktu, který mluví anglicky, i případ s `"jazyk": "en"`:
   ```json
   "hodnoceni": [
     { "text": "Zimní 205/55 R16 4 ks, letní 195/65 R15 2 ks", "jazyk": "cs",
       "ocekavano": { "polozky": [
         { "rozmer": "205/55 R16", "kusu": 4, "sezona": "zimni" },
         { "rozmer": "195/65 R15", "kusu": 2, "sezona": "letni" } ] } } ]
   ```
   V `ocekavano` jen pole, na kterých záleží (text se porovná bez velikosti
   písmen a mezer, `{"obsahuje": "…"}` = stačí část). Přidej i případy, které
   se snadno spletou. Firma podle nich vybírá model; funkci, kterou žádný
   model nezvládne aspoň na 90 %, brána vypne. CI formát hlídá.
3. **Jedno volání, žádný chat, žádné obrázky.** Text do 20 000 znaků.
   Co je za tím (chat, hledání podle významu, fotky), napiš do spec jako
   žádost o novou schopnost — rozhoduje majitel.
4. **Výsledek je návrh.** Ukaž ho se `SimteGen.ai.stitek(pouziti, data)`
   (schválený štítek „Návrh od AI. Zkontrolujte ho před uložením.“ a „Nahlásit“,
   které pošle návrh podpoře), zákazník ho
   potvrdí nebo upraví; hodnoty vkládej jen přes `textContent`/`value`,
   nikdy `innerHTML`. Po potvrzení `SimteGen.ai.vysledek(pouziti,
   "prijato" | "upraveno" | "zamitnuto")`, při zobrazení tlačítka
   `SimteGen.ai.ukazano(pouziti)`.
5. **Kredity, období, zkušební doba a ochranná lhůta jsou věc modulu.**
   Neprogramuj vlastní počítání kreditu ani rezervace a nesahej na tabulky
   `ai_ucty`, `ai_kredity`, `ai_pouziti` (CI zápis mimo `ai.js` odmítne).
   Kdo AI smí podle rolí produktu (např. jen správce, ne člen s právem
   čtení), nastav v produktovém middlewaru `context.data.ai_smi = false`;
   modul pak odpoví kódem `role`. Když se ti pravidla modulu zdají špatná,
   napiš to do spec jako připomínku k modulu — oprava patří do modulu.
6. **Aplikace funguje bez AI.** Když `SimteGen.ai.stav()` vrátí
   `dostupne: false`, tlačítko schovej. Když návrh vrátí `ok: false`, ukaž
   `zprava` a nech zákazníka pokračovat ručně.
7. **Upozornění při prvním použití** (schválený text) ukáže `SimteGen.ai.navrh`
   samo; vlastní upozornění nepiš a texty pomocníka neměň — schválil je právník.
8. **Zapíná si ji zákazník sám** — přepínač v nastavení účtu
   (`SimteGen.ai.zapni`), vedle krátké věty, co se posílá a kam (zásady
   ji mají z manifestu). Dokud ho nezapne, nic se neposílá.
9. **Neposílej víc, než funkce potřebuje.** Žádné e-maily, telefony ani
   jména, pokud je funkce opravdu nepotřebuje; nikdy zvláštní kategorie
   údajů (zdraví, víra…).
9. Náhled větve a ukázkový účet dostávají předvídatelná ukázková data —
   tak se funkce testuje i bez brány.
