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
   Jméno funkce `^[a-z][a-z0-9_]{0,39}$`, krátké (u dlouhého jména repa CI
   povolí méně — jméno je součástí id hodnoticího případu), `ucel` do 300 znaků, nejvýš 20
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
   písmen a mezer, `{"obsahuje": "…"}` = stačí část). Přesnou hodnotu čekej
   jen u čísla, výběru a textu, jehož tvar účel předepisuje (205/55 R16);
   volný text (poznámka, místo, jméno) jako `{"obsahuje": "…"}` s jádrem —
   „regál B2“ místo „B2“ je správně, ne chyba. Přidej i případy, které
   se snadno spletou. Firma podle nich vybírá model; funkci, kterou žádný
   model nezvládne aspoň na 90 %, brána vypne. CI formát hlídá.
   **Novou nebo změněnou funkci firma vyhodnotí ještě před PR.** Neprojde-li,
   dostaneš zpět, co který model v kterém případu vrátil — oprav `ucel` nebo
   schéma, ne případy. Případ z main nemaž, nezmenšuj jejich počet a přesné
   očekávání neměň, ledaže byl chybný sám případ (to napiš do spec) — kód
   to porovnává s main a recenzent to vidí. Případy přidávat smíš.
3. **Jedno volání, žádný chat.** Text do 20 000 znaků, nebo jedna fotka.
   Co je za tím (chat, hledání podle významu, video), napiš do spec jako
   žádost o novou schopnost — rozhoduje majitel.
   **Funkce s fotkou** (`"vstup": "foto"`) čte z fotky VĚCÍ A DOKUMENTŮ
   vytištěný text do polí: štítek, typový štítek, dodací list, faktura.
   Nikdy nic o lidech — žádné pole na obličej, vzhled, věk, pohlaví,
   náladu, totožnost ani poznávací značku (brána to modelu zakazuje
   a recenzent takovou funkci vrátí). Na stránce jen
   `SimteGen.ai.fotoTlacitko(pouziti, poVysledku)` — tlačítko „Vyfotit“
   se schválenou nápovědou a kreditem; poučení B2 ukáže modul sám, vlastní
   `<input type=file>`, který posílá fotku, nepiš. Výsledek ukaž se štítkem
   jako u textu. Hodnoticí případ fotky nemá `text`, ale popis vymyšleného
   snímku, který firma nakreslí:
   `{"snimek": {"druh": "stitek", "radky": ["205/55 R16 91H", "DOT 2423"]}, "jazyk": "cs", "ocekavano": {"rozmer": "205/55 R16"}}`
   — `druh` je `stitek` (první řádek velkým písmem) nebo `doklad` (první
   řádek nadpis, řádek s ` | ` je řádek tabulky); nejvýš 10 řádků po 100
   znacích, celkem 600. Do snímku dej i to, co se plete (DOT vedle
   rozměru, víc čísel na dokladu), a vymyšlené firmy a jména.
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
   Limit návrhů patří k ceně (podmínky na něj odkazují): na obrazovku
   s předplatným dej `<p class="popisek" data-ai-limit hidden></p>` hned
   pod cenu — větu i čísla doplní `simtegen.js` z ceníku, sám je nepiš.
6. **Aplikace funguje bez AI.** Když `SimteGen.ai.stav()` vrátí
   `dostupne: false`, tlačítko schovej. Když návrh vrátí `ok: false`, ukaž
   `zprava` a nech zákazníka pokračovat ručně.
7. **Upozornění při prvním použití** (schválený text) ukáže `SimteGen.ai.navrh`
   samo; vlastní upozornění nepiš a texty pomocníka neměň — schválil je právník.
8. **Zapíná si ji zákazník sám** — přepínač v nastavení účtu
   (`SimteGen.ai.zapni`), vedle krátké věty, co se posílá a kam (zásady
   ji mají z manifestu). Dokud ho nezapne, nic se neposílá. Zapnutí je
   souhlas s doplňkem podmínek: `zapni(true)` sám ukáže schválený text B0
   s odkazy na podmínky, smlouvu o zpracování a zásady a zapne až po
   „Souhlasím“ — vlastní souhlas nepiš a na `/api/ai/nastaveni` nesahej
   mimo `SimteGen.ai`. Když `zapni` vrátí `ok: false` (zákazník zrušil),
   nech přepínač vypnutý a ukaž `zprava`.
9. **Neposílej víc, než funkce potřebuje.** Žádné e-maily, telefony ani
   jména, pokud je funkce opravdu nepotřebuje; nikdy zvláštní kategorie
   údajů (zdraví, víra…).
10. Náhled větve a ukázkový účet dostávají předvídatelná ukázková data —
   tak se funkce testuje i bez brány.

## Jak napsat účel, aby ho model plnil

Z pilotu (převod seznamu pneu v Pneuskladu, prosinec 2026) — každá z těch
vět byla jedno kolo hodnocení, které neprošlo:

- **Každé pole jmenuj.** Co má model přepsat, napiš i s cílovým polem
  („telefony opiš do telefon“). Věc, které účel pole nedá, model zahodí
  nebo ji dá jinam.
- **Řekni, kam patří zbytek.** Text řádku, který nepatří do žádného pole
  (sloupec Pozn., „bez disků“), model jinak vynechá: „zbylý text řádku vždy
  opiš do poznamka“.
- **Předepsaný tvar ukaž na vstupu, který se plete.** „Rozměr vždy přepiš na
  tvar 205/55 R16 (i z 205/55r16)“ — bez té závorky model opsal, co dostal.
- **Hlavička tabulky je nápověda, ne řádek.** Když vstup může mít hlavičku,
  řekni, že popisuje sloupce; jinak z ní vznikne položka.
- **Skryté údaje čísluj.** Když stránka údaje, které funkce nemusí číst,
  před odesláním nahradí zástupkami, čísluj je (⟨T1⟩, ⟨T2⟩ …) a v účelu
  řekni, do kterého pole je opsat; stránka je po návratu vrátí.
- **„Nic nevymýšlej“ na konec.** Pole, o kterém vstup mlčí, má zůstat
  prázdné — v případu ho čekej jako `null` (u textového pole stačí i `""`;
  u čísla, výběru a ano/ne CI `""` odmítne).
- **Do 300 znaků.** Krátké rozkazovací věty, nejdřív pravidla, na kterých
  hodnocení padá. Co se nevejde, je znamení, že funkce dělá moc věcí naráz.
- **Náhodné selhání, které se mezi koly stěhuje** z případu do případu,
  není chyba účelu — to firma řeší u modelu. Účel měň podle toho, co se
  opakuje.
