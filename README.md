# Produkt SimteGen — šablona s pamětí

Repozitář vznikl ze šablony `simtegen-sablona-pamet`: produkt, který si smí
pamatovat data zákazníka. Oproti základní šabloně nese účty (přihlášení
jednorázovým e-mailovým odkazem, žádná hesla), databázi Cloudflare D1
s primární instancí v EU a hotová GDPR API. Pravidla:

- **`web/` je frontend, `functions/` je API.** Frontend zůstává statická
  stránka bez závislostí a build systému; serverová logika jsou Cloudflare
  Pages Functions — čisté JS soubory, žádné závislosti, sdílené pomůcky
  v `spolecne.js` (mimo `functions/`, aby se nestaly routou).
- **Každá nová tabulka = tři kroky.** Migrace v `db/migrace/NNNN_*.sql`
  (append-only, aplikuje ji CI), sloupec `uzivatel_id` (export a smazání
  účtu jsou generické právě přes něj) a záznam v `data-manifest.json`
  (`ukladame`: entita, účel, pole, retence). CI shodí build, když něco
  z toho chybí.
- **Zásady se nikdy nepíšou ručně.** Celý právní balík generuje
  `python3 vykresli_zasady.py` z manifestu — **šest souborů**:
  `web/zasady.html`, `web/podminky.html`,
  `web/zpracovatelska-smlouva.html`, `web/odstoupeni-formular.html`,
  `ZAZNAM_O_ZPRACOVANI.md` a `POSTUP_PRI_INCIDENTU.md`.
  CI je porovnává se skutečností znak po znaku.

  **Před každým commitem spusť:**

  ```sh
  python3 vykresli_zasady.py && python3 kontrola_manifestu.py
  ```

  Platí to i když jsi manifest nezměnil: generátor se obnovuje ze šablony
  a CI chce čerstvý výstup. Krok „Kontrola manifestu proti kodu“ padá na
  exit code 1 právě tehdy, když se tohle vynechá.
- **Ven se volá jen to, co manifest deklaruje** (`sluzby_treti_strany`).
  Frontend nevolá ven vůbec — jen vlastní `/api/`.
- **Nasazuje se výhradně merge do `main`.** Stavitel pushuje jen větve
  `build/*`; preview má **vlastní databázi** `<repo>-db-nahled`, takže se
  test nikdy nedotkne zákaznických dat.
- **`.github/` patří člověku.** Token SimteGenu na workflow soubory nemá
  právo, GitHub takový push odmítne celý.
- Časy v databázi jsou unixové sekundy (INTEGER); tokeny se ukládají jen
  jako SHA-256 otisky.

Přihlášení bez nastaveného `RESEND_API_KEY`/`EMAIL_ODESILATEL` (typicky
preview) běží ve **vývojovém režimu** — odkaz se vrací v odpovědi místo
e-mailu. Takové nasazení se nesmí vydávat za skutečnou přihlašovací hranici;
produkce se zákazníky ty dva údaje vyžaduje (org secret + variable).

Produkční URL: `https://<název-repa>.pages.dev`, preview:
`https://<větev>.<název-repa>.pages.dev`. Postup při úniku dat:
`POSTUP_PRI_INCIDENTU.md`.

## Připomínka „nachystat kola“

Pages Functions nemají cron, takže appka sama večer nic neodešle. Místo toho
si mechanik na obrazovce **Připravit kola** vytvoří připomínku do kalendáře
v telefonu (`.ics` se soubor stáhne, událost je v 18:00 den PŘEDEM a má
upozornění; v popisu jsou kódy sad a místa v regálu). Soubor vzniká
v prohlížeči z dat, která už jsou na obrazovce — nic se nikam neposílá
a žádná další služba v manifestu nepřibyla. Druhá cesta zůstává: tlačítko
„Poslat si seznam e-mailem“ (Resend, deklarovaný).

## Jak zapsat platbu předplatného

S penězi aplikace nepracuje: zákazník objedná v appce (`/api/objednavka`),
provozovatel dostane objednávku e-mailem, vystaví fakturu a **po zaplacení**
ručně zapíše zaplacené období. Aplikace pak jen čte `predplatne.plati_do`.

```sh
wrangler d1 execute <repo>-db --remote --command \
  "INSERT INTO predplatne (uzivatel_id, plati_do, poznamka, zmeneno)
   VALUES (<id>, unixepoch() + 365*24*3600, 'faktura 2026-014', unixepoch())
   ON CONFLICT(uzivatel_id) DO UPDATE SET
     plati_do = excluded.plati_do,
     poznamka = excluded.poznamka,
     zmeneno  = unixepoch();
   INSERT INTO platby (uzivatel_id, mesice, poznamka)
   VALUES (<id>, 12, 'faktura 2026-014');"
```

- `uzivatel_id` je účet **provozovny** (`SELECT id, email FROM uzivatele`),
  ne pozvaného mechanika — předplatné patří servisu, ne osobě.
- Při **obnovení** počítejte od dosavadního `plati_do`, ne od dneška, ať
  zákazník nepřijde o zbytek zaplaceného období:
  `plati_do = MAX(plati_do, unixepoch()) + 365*24*3600`.
- `platby` je historie (kvůli otázce „přišel druhý nákup?“), `predplatne`
  je aktuální konec období. Zapisujte obojí.
- Stav objednávky se posouvá tamtéž:
  `UPDATE objednavky_predplatneho SET stav = 'zaplacena' WHERE id = <č.>;`

Co čeká na zaplacení (dokud je objednávka ve stavu `nova`, servis si další
objednat nemůže — další objednávku si proto může sám zrušit v aplikaci):

```sh
wrangler d1 execute <repo>-db --remote --command \
  "SELECT o.id, o.vytvoreno, o.mesice, o.varianta, o.cena_czk, o.fakturace, u.email
   FROM objednavky_predplatneho o JOIN uzivatele u ON u.id = o.uzivatel_id
   WHERE o.stav IN ('nova', 'fakturovana') ORDER BY o.id"
```

**Částky jsou jen ve `web/cenik.json`** (build 41, píše ho SimteGen). Úvod si
je bere přímo (`data-cena`), `/api/ja` a `/api/objednavka` přes `nactiCenik`
v `cenik.js`. Změna ceny = změna jednoho souboru.

- `cenik.js` v kořeni repa má jen názvy, období a popisy variant. `standard`
  je v ceníku položka s `id` `doporuceni`, `sezona` a `vetsi` se hledají podle
  shodného názvu. **Při přejmenování položky přepište i název v `cenik.js`.**
- Varianta, která v ceníku chybí, nemá celou kladnou cenu v Kč nebo má jiné
  `mesicu` než své `obdobi`, se nenabízí a objednávka ji odmítne (409,
  `cenik_bez_varianty`).
- Když ceník nejde načíst, `/api/ja` vrátí 200 s prázdnými variantami
  a objednávka 503 (`cenik_nedostupny`). Náhradní částka neexistuje.
- Stránka posílá v `cena_czk` částku, kterou má zákazník na obrazovce
  (build 42). Server ji jen porovná s vlastním výpočtem: když se liší nebo
  chybí, nic neuloží a vrátí 409 (`cena_se_zmenila`). Stránka pak ukáže
  novou cenu a čeká na další klepnutí.
- `popis` a `aplikace.dlouhy_popis` v `data-manifest.json` ani
  `uat/scenare.json` částku předplatného neobsahují a nepatří tam.

Jakmile majitel doplní daňový režim do `data-manifest.json` (klíč
`cena_dph`, např. „bez DPH, poskytovatel není plátcem DPH“), přepište
stejnou větu do `CENA_DPH` v `cenik.js` a přegenerujte zásady — appka ji
pak ukáže u částky. Dokud je slot prázdný, appka o DPH mlčí.

**Po prvním nasazení tohoto modulu** migrace `0005_predplatne.sql` převedla
servisy, které dosud platily přes `nastaveni_servisu.plan`, a dala jim rok
runwaye. Zkontrolujte `SELECT * FROM predplatne;` a upravte `plati_do`
podle skutečné faktury.

## Angličtina

Od buildu 15 mluví aplikace česky i anglicky (jazykový systém šablony,
DESIGN.md → Jazyky a měny). Čeština zůstává v HTML. Prvek, jehož text se
překládá, má klíč `data-t="…"` (`data-t-placeholder`, `data-t-aria-label`)
a slova jsou ve `web/texty.js` v obou jazycích. Ve skriptu se píše
`SimteGen.t("klic", {promenna})`, počty `pocet(n, "sada")` (tvary
`pocet.*` ve slovníku).

- **Každý nový český text** v `index.html` potřebuje klíč v `texty.js`
  (cs i en se stejnými `{proměnnými}`). Jinak ho `kontrola_jazyku.py`
  nebo vizuální kontrola na `?jazyk=en` odmítne.
- **Každá nová hláška API** (`{chyba: "…"}`) potřebuje řádek
  v `HLASKY_SERVERU` (nebo `HLASKY_VZORY`, když obsahuje číslo či čas)
  ve `web/pneusklad.js` a klíč `chyba.*` ve slovníku. Jinak anglická obrazovka
  ukáže jen obecnou větu.
- **Jazyk se volí sám** (od buildu 16): `?jazyk=` → ruční volba v tomto
  prohlížeči → jazyk prohlížeče (slovenština = čeština). Ručně se mění jen
  řádkem „Jazyk“ na obrazovce Účet a data (`<div data-prepinac-jazyka>`,
  kreslí ho `simtegen.js`; jinde ho nepřidávejte). Přihlášenému se ruční
  volba uloží na účet (tabulka `predvolby`, `/api/predvolby`; `/api/jazyk`
  patří šabloně a jazyk pro e-maily si ukládá sama) jako volba
  osoby, ne servisu, a po přihlášení má přednost. Účet bez volby (`null`)
  nic nevnucuje. E-mail „Příprava na …“ (`/api/priprava`) jde v jazyce
  toho, kdo ho posílá.
- **Měna** na úvodu se řídí zemí (`simtegen.js`, `data-cena`), přepínač
  měny produkt nemá. Fakturační objednávka je dál jen v Kč.
- **Ceník** má u variant a délek anglické texty (`*_en` v `cenik.js`).
  Při změně názvu nebo jednotky přepište obojí.
- **Česky zůstávají** potvrzovací stránka `/api/overeni`, `web/play.js`,
  e-maily k fakturační objednávce a formulář odstoupení. Na potvrzovací
  stránku upozorní anglický text po odeslání odkazu (`uvod.email_cesky`);
  až bude anglicky, smažte ho.
  Nápověda (`napoveda.json`) má od buildu 18 i anglickou část `en`.
- **Patička anglicky** (build 44): zásady a podmínky přepíná na anglické
  stránky `simtegen.js`. Smlouvu o zpracování nezná, proto její cíl nastavuje
  `vykresliJazyk` v `pneusklad.js`. Nastavuje i text a cíl „Help“: odkaz na
  nápovědu hlídá `vykresli_napovedu.py` znak po znaku, takže nesmí mít `data-t`.
- **Anglický úvod při zkoušení:** v českém prohlížeči se úvod otevře česky,
  i v anonymním okně, a přepínač na něm záměrně není (DESIGN.md, Jazyky
  a měny). Otevřete `/?jazyk=en`, nebo `/en` a „Open the app“.

Slovník oboru: sada = tyre set, regál = rack, místo = rack position,
štítek = label, uskladnění = storage, přezutí = tyre change, výdej =
release, dezén = tread, SPZ = plate, objednávka = booking, správce /
mechanik / jen čtení = admin / mechanic / read only.

## Úvod, patička a texty (build 16)

- **Úvod** má jen hlavní větu, podvětu, tři krátké přednosti, kartu
  jednoho tarifu (`data-cena="doporuceni"` z `web/cenik.json`, měnu dává
  země) s větou o zkušebním období a tlačítko „Začít zdarma“. „Vyzkoušet
  ukázku“ je jen v aplikaci z Google Play (`.jen-v-aplikaci`).
- **Patička** (nápověda a právní odkazy na jednom řádku) je vidět jen na
  úvodu a v Účtu — řídí to `body[data-aktivni-obrazovka]` (od buildu 18; `data-obrazovka` patří jen tlačítkům menu), který nastavuje
  `ukaz()`. Nahlásit chybu je na konci řádku patičky (DESIGN.md, Text)
  a navíc v menu a v hlavičce telefonu.
- **Spodní menu** na telefonu je až po přihlášení.
- **Texty:** pod nadpisem sekce žádný vysvětlující odstavec, prázdný stav
  jedna krátká věta. Vizuální kontrola počítá slova (`p`, `.napoveda`):
  nejvýš 20 v jedné větě a 50 na obrazovce (DESIGN.md, Text). Angličtina
  se drží stejně krátká.

## Skripty a přihlášení (build 18)

- **Skript aplikace není inline.** Do buildu 17 stál celý v `index.html`
  a počítadlo chyb šablony (`/api/chyba-stranky`, tabulka `chyby_stranek`)
  z inline skriptu nepozná soubor ani řádek — všechno skončilo jako
  „jine“. Teď:
  - `web/pneusklad.js` — obrazovky, evidence, objednávky, předplatné, jazyk;
  - `web/prihlaseni.js` — kroky přihlášení, každý ve vlastní funkci
    (odeslání odkazu, tarif na úvodu, úvod, první obrazovka po přihlášení,
    návrat po přihlášení, Zpět bez přihlášení), aby řádek v počítadle řekl
    krok;
  - v `index.html` zůstává jen start: `zapisNavstevu` (`POST /api/navsteva`)
    a `obnov()` se `SimteGen.kdoJsem()`.
  Klasické skripty, ne moduly: sdílí jeden globální rozsah jako dřív.
- **Odeslání odkazu** je během požadavku zablokované (Enter i klepnutí
  pošle jeden odkaz) a výpadek sítě ukáže větu pod polem.
- **Výpadek sítě po `/api/ja`** ukáže pruh „Zkusit znovu“ místo věčné
  kostry Načítání; `obnov()` běží vždy jen jednou naráz.
- **Návrat po přihlášení:** když si zákazník na úvodu nechal poslat odkaz
  a karta nebo aplikace se pak vrátí do popředí, jednou se zeptá
  `SimteGen.kdoJsem()`; přihlášenému načte stránku znovu (start ho otevře
  na Dnes). Bez odeslaného odkazu se nekontroluje nic: „Vyzkoušet ukázku“
  (`play.js`) si relaci zakládá sama a nové načtení uprostřed zakládání
  ukázkových dat by účet nechalo bez dat.
- **Nečekaná chyba** v těchto krocích se vyhodí znovu mimo promise
  (`ohlasChybu`), aby ji počítadlo zapsalo se souborem a řádkem.
- **Aplikace se nespustila:** když `pneusklad.js` nebo `prihlaseni.js`
  nedorazí nebo při načtení spadne, start ukáže nahoře hlášku `start.chyba`
  s podrobnostmi. Jsou v ní stav a typ odpovědi na soubor, začátek těla
  a zachycená chyba se souborem a řádkem. Nic se nikam neposílá.
- **`window.ukaz(id)`** (volá ho šablona při otevření platby a vizuální
  kontrola) obrazovku přepne a přihlášenému i načte (`obnovAktivni`),
  stejně tak během běžícího startu. Detail sady bez vybrané sady otevře
  Sklad. Vnitřní `ukaz()` jen přepíná, data si načítají obsluhy samy.
  `window.ukaz`, menu a šipka Zpět se registrují hned na začátku
  `pneusklad.js`. Start obaluje vykreslení před otevřením Dnes (`zkus()`),
  takže chyba v nich nezastaví první obrazovku a počítadlo ji ukáže
  se souborem a řádkem.

## Převod seznamu (build 23)

Obrazovka **Převést seznam** (odkaz „Převést seznam →“ v nadpisu Skladu
a tlačítko v prázdném stavu Dnes) převede
starou tabulku nebo sešit do skladu. Skript je `web/import.js` (`defer`),
server `functions/api/import-sad.js`. Nová tabulka ani migrace nepřibyla.

- **Rozdělení bez AI** (`rozdelBezAI`, vždy, v prohlížeči): oddělovač
  (tabulátor z Excelu, `;`, `,`, dvě mezery, jinak volný text), hlavička
  tabulky podle názvů sloupců, vzory rozměru, telefonu, SPZ, kusů, sezóny,
  značky a místa. CSV z českého Excelu ve windows-1250 se přečte taky.
- **Pomocník AI** jen na řádky bez jména nebo rozměru, nejvýš 300 řádků
  po 40 na jedno volání, funkce `import_sad` ve `web/ai-funkce.json`.
  Telefony a e-maily jdou do AI jako značky `⟨T1⟩` / `⟨E1⟩`. Výstup se
  znovu ověří (rozměr, sezóna, kusy, délky) a ukáže se se štítkem modulu.
  Zapíná a používá ho jen správce účtu — majitel provozovny — v Nastavení →
  Účet a data (jak říká zpracovatelská smlouva); pozvaní kolegové převádějí
  bez AI. Soubory modulu se needitují, pojistky drží produktový
  `functions/_middleware.js` (běží před modulem a obnovu šablony přežije):
  - `POST /api/ai/nastaveni` a `/api/ai/navrh` jen od majitele provozovny
    (`data.servis.vlastni`), jinak 403 s kódem `vypnuto`;
  - ostatním nastaví `context.data.ai_smi = false`, modul jim pak odpoví
    kódem `role` (AI.md bod 5);
  - nejvýš 12 návrhů za minutu na účet (atomické `vLimitu`);
  - kredit, jeho období, atomickou rezervaci i ochrannou lhůtu vede jen
    modul (`ai.js`); produkt tabulky `ai_ucty`, `ai_kredity` ani
    `ai_pouziti` nezapisuje (CI to hlídá). Modul počítá kalendářní měsíc;
    výhrada majitele „období podle předplatného“ čeká na opravu modulu
    (SPEC.md bod 15);
  - veřejný relay `/api/ai-stav` (mini PC → AI brána, jednou za hodinu):
    každý požadavek se počítá jen podle adresy (6/h, 30/den), strop
    produktu (12/h, 60/den) počítá jen příkazy, které brána přijala (2xx),
    takže ho nepodepsané požadavky nevyčerpají; tělo nad 60 kB odmítnuto
    podle hlavičky;
  - `/api/ai/nahlasit` jen se zapnutým pomocníkem a s atomickými limity
    jako `/api/hlaseni` (5/h na účet, 30/h a 200/den za produkt); ukázkové
    účty mají společný strop 20/h.
- **Limit zkušebního období při převodu** se vynucuje v samotném zápisu
  (podmíněný `INSERT … SELECT … WHERE počet < limit`), ne čtením předem.
- **Sezóna se nehádá:** řádek bez sezóny má „Chybí sezóna“ a zaškrtnout
  jde až po volbě chipu „Kde chybí sezóna“ nebo sezóny u řádku. Totéž
  řádky bez jména nebo rozměru; „Už v evidenci“ jde vědomě zaškrtnout.
- **`ukaz` je `const`, ne `function`.** Funkce deklarovaná na nejvyšší
  úrovni klasického skriptu je vlastnost `window`, takže `window.ukaz =
  otevriZvenku` dřív přepsalo i vnitřní `ukaz` a `otevriZvenku` volalo
  samo sebe (start padal na „Maximum call stack size exceeded“, obrazovky
  otevřené zvenku zůstaly bez dat). Vnitřní přepínání je `prepniObrazovku`;
  nové jméno, které má být i na `window`, nikdy nedeklarujte jako
  `function` se stejným jménem.
- **„Vyzkoušet na ukázce“** v kroku 1 vloží vymyšlený seznam a rozdělí ho;
  z něj fotí snímky převodu (`aplikace.snimky`). Klepnutí na Uložit během
  kontroly evidence se zařadí a uloží hned po ní.
- **Bez zacyklení:** `window.ukaz` běží jen jednou naráz a `nactiHlavni`
  volá obsluhy z `import.js` až v další úloze (`setTimeout`). Start volá
  obnovu obrazovky i přepnutí na Dnes přes `zkus()`, takže chyba v nich
  Dnes nezastaví. Hláška startu ukazuje jen větu, podrobnosti jsou
  v konzoli (`Pneusklad: start — …`).
- **API** `POST /api/import-sad`:
  - `zkontrolovat` vrací jen čísla, ne údaje z kartotéky: shodu se
    zákazníkem (číslice telefonu, jinak jediná shoda jména) a „už
    v evidenci“ (stejný zákazník, stejný rozměr, uskladněno);
  - `ulozit` bere nejvýš 50 řádků, výsledek je po řádcích a hlídá limit
    zkušebního období;
  - `vratit` smaže jen vlastní sady uskladněné před méně než 24 h a bez
    objednávky a jen nové zákazníky, na kterých nic nevisí.
- Telefon je při převodu nepovinný. Původní kód štítku jde do poznámky.
- **Nová sada bez známého majitele** (build 23): krok „Čí jsou kola“ jde
  přeskočit, zákazník se jmenuje podle SPZ (nebo vozidla) a telefon je
  nepovinný i v `/api/sady`. V kartotéce zůstává telefon při úpravě
  povinný.
- „Vyzkoušet na ukázce“ vkládá deset vymyšlených řádků; poslední má rozměr
  bez „R“ („195/65 15“), aby šlo vyzkoušet doplnění v panelu Upravit sadu.
  Datum příjmu je den převodu, cena je výchozí cena z Nastavení.
- Hlášky serveru mají `kod` bez tečky (`import_chybi_jmeno` …), protože
  `SimteGen.chyba` jiný kód nepřeloží.

## Souhlas spotřebitele u objednávky (build 35)

- Znění je od advokáta a **nesmí se přeformulovat**. Je na třech místech:
  `pred.souhlas` ve `web/texty.js` (česky i anglicky), tentýž český text ve
  `web/index.html` a potvrzovací e-mail ve `functions/api/objednavka.js`.
  E-mail má záměrně jiné znění než zaškrtávátko.
- Výslovná žádost o zahájení služby se opírá o § 1824a odst. 3, zánik práva
  na odstoupení o § 1837 písm. a) občanského zákoníku, stejně jako platné
  podmínky.
- Znění na stránce a v textech hlídá `uat/scenare.json`, e-mail žádný test
  nečte. Ukládá se jen příznak a čas souhlasu, ne jeho text.

## Google Play

Pneusklad je od buildu 10 i aplikace v Google Play (Trusted Web Activity,
balíček `cz.simtegen.pneusklad` — **nikdy neměnit**). V aplikaci se
předplatné kupuje přes Google Play, na webu dál fakturou. Obojí končí ve
stejném `predplatne.plati_do` provozovny (platí pozdější datum) a každé nové
zaplacené období se zapíše i do `platby`.

**Co musí udělat majitel v Play Console:**

1. **Předplatné.** Modul ze šablony (`play_nakupy.js`, `web/play.js`) zná
   jen dvě ID produktu: `predplatne_mesic` (1 měsíc) a `predplatne_rok`
   (12 měsíců). Založte **jen `predplatne_mesic`** (Standard) za měsíční
   cenu položky `doporuceni` ve `web/cenik.json`. Při změně ceny ji změňte
   i tam. `predplatne_rok` nezakládejte — schválený ceník roční cenu
   nemá a aplikace by ji ukázala. **Sezónní vstup
   a Větší provozovna se v aplikaci koupit nedají**, dokud
   šablona nepozná víc produktů. Na webu je fakturou objednat lze.
2. **Otisk podpisového klíče.** Play Console → Integrita aplikace → SHA-256
   otisk → do `data-manifest.json`, `aplikace.otisky`, pak
   `python vykresli_aplikaci.py`. Do té doby aplikace běží s adresním řádkem.
3. **Servisní účet na ověření nákupů.** Samostatný účet s oprávněním jen
   „Spravovat objednávky a předplatná“. Jeho JSON patří do secretu
   `PLAY_NAKUPY_UCET`, balíček do `PLAY_BALICEK`. Bez nich aplikace nákup
   neověří a předplatné nezapíše (`/api/play` vrátí 503).
4. **Bezpečnost údajů a obsah aplikace.** Odpovědi jsou v
   `play/BEZPECNOST_DAT.md` (generované z manifestu). Pro kontrolora Googlu
   je na přihlašovací obrazovce „Vyzkoušet ukázku“ — dočasný účet na
   24 hodin s daty z `play/ukazka.json`.

**Kdo v aplikaci kupuje:** jen **majitel účtu** (ten, kdo provozovnu
založil). `/api/play` připisuje nákup na účet přihlášené osoby, kdežto
předplatné patří provozovně (`servis.id`). Pozvaný správce by zaplatil za
svůj prázdný účet, proto mu aplikace nákup neukáže a napíše, kdo kupuje.

**Ukázková data mají dvě podoby:** „Vyzkoušet ukázku“ (`/api/ukazka`,
šablona, dočasný účet) a „Naplnit ukázkovými daty“ v Nastavení
(`/api/ukazkova-data`, ve vlastním účtu, označené `ukazka = 1`).

Po každé změně manifestu: `python vykresli_zasady.py && python
vykresli_aplikaci.py && python kontrola_manifestu.py`. Generované soubory
(`web/manifest.webmanifest`, ikony, `web/sw.js`, `web/offline.html`,
`web/.well-known/assetlinks.json`, `web/ukazka.json`, `play/zaznam.json`,
`play/BEZPECNOST_DAT.md`) se needitují ručně.
