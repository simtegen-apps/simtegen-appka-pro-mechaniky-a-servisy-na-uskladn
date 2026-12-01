# Specifikace — build 18

Build 18 opraví příčiny chyb skriptu na přihlášení a načítání, které jsem našel v kódu. Přihlášení dnes padá při slabém signálu, odkaz jde odeslat dvakrát a po výpadku zůstane aplikace navždy na kostře načítání. Nikdo také nezkontroluje, jestli se zákazník mezitím přihlásil odkazem v jiné kartě nebo v prohlížeči. Produktový skript se přestěhuje z index.html do dvou souborů (web/pneusklad.js, web/prihlaseni.js), takže počítadlo chyb místo „jine“ zapíše soubor a řádek, a tím i krok přihlášení. Obrazovky, texty, data, ceny ani funkce se nemění.

## Placená hodnota (proč přijde druhý nákup)
Platí se dál 129 Kč měsíčně za provozovnu za evidenci, kde leží čí kola, za štítky a za objednávky s připomínkou, a druhý nákup přichází každou sezónu, protože kola zůstávají v regálu. Tenhle build hodnotu nepřidává: odstraňuje překážku na cestě k ní. Kdo se nepřihlásí, nezaloží účet, nezačne zkušební období a nikdy nezaplatí.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová, pryž a výstražné štítky v dílně), kontrast na papíře #f6f4ef asi 4,7:1, tedy ≥ 4,5:1. web/styl.css, web/produkt.css a DESIGN.md se nemění. Žádná nová třída, barva ani obrazovka.

TYPY OBRAZOVEK: všechny zůstávají PŘEHLED. Nástroj produkt nemá: zákazník nic neskládá, sada se zapisuje a štítek se tiskne. Pokus mění jen chování dvou obrazovek, jejich vzhled ne:

1) Načítání (#obrazovka-nacitani), přehled, bez akce.
   - Načítání: .kostra jako dosud.
   - NOVĚ chyba: když po /api/ja selže síť při načítání nastavení, aplikace nezůstane navždy na kostře. Ukáže pruh šablony „Zkusit znovu“ (SimteGen.offline(obnov)) a po úspěchu ho schová (SimteGen.spojeno()).
   - Když server mezitím odpoví 401, otevře se přihlášení.
   - Prázdný stav nemá (je to přechod).
2) Úvod a přihlášení (#obrazovka-prihlaseni), přehled, hlavní akce „Začít zdarma“. Rozložení buildu 16 beze změny: H1, podvěta, tři přednosti, karta tarifu, pole „E-mail provozovny“, tlačítko v .lista-dole, vedlejší „Vyzkoušet ukázku“ (data-ukazka, .jen-v-aplikaci). Tablet a notebook: .mrizka s7 vlevo, s5 vpravo.
   - Načítání: kostra ceny jako dosud. Během odesílání je tlačítko zablokované (disabled, aria-busy) a pod polem stojí „Odesílám…“, takže Enter + klepnutí nepošle dva odkazy.
   - Chyba: hláška serveru pod polem jako dosud. NOVĚ i při výpadku sítě, kdy se ukáže stávající „Něco se nepovedlo. Zkuste to prosím znovu.“ a tlačítko se odblokuje (dnes zůstane „Odesílám…“ navždy).
   - Prázdný stav: obrazovka prázdná nebývá.
   - NOVĚ návrat: když se zákazník vrátí do karty nebo aplikace (visibilitychange na viditelnou, pageshow z mezipaměti zpět), zatímco je na přihlášení, aplikace jednou zjistí stav přes SimteGen.kdoJsem().
     - Při „prihlasen“ rovnou otevře Dnes (u nového účtu s průvodcem a prázdným stavem).
     - Při „odhlasen“ zůstane, jak je.
     - Žádné dotazování v intervalu.
   - Tlačítko Zpět bez přihlášení nechá přihlášení a neotevře Dnes odhlášenému.
3)–16) Dnes, Sklad, Zákazníci, Zákazník, Sada, Nová sada, Objednávky, Nová objednávka, Příprava kol, Sezónní přehled, Nastavení, Tým, Účet a data, Předplatné: beze změny (typ, hlavní akce, prázdné, načítací i chybové stavy podle SPEC buildu 16). Prázdný stav Dnes s „Naplnit ukázkovými daty“ zůstává.

NAVIGACE: beze změny 4 položky (Dnes · Sklad · Objednávky · Nastavení), hlavní hodnota na 0–1 klepnutí, štítek na 2. Spodní pás na telefonu až po přihlášení. Na tabletu a notebooku levý pruh.

TEXTY: žádný nový ani změněný text. Použije se stávající obecne.odesilam a obecne.nepovedlo_znovu (česky i anglicky v texty.js). Kdyby stavba přece jen potřebovala nový klíč, patří do obou jazyků.

ODCHYLKA K POTVRZENÍ MAJITELEM: zadání chce v hlášení chyby „zařízení“. Počítadlo chyb (functions/api/chyba-stranky.js, migrace 0930, web/simtegen.js) je infrastruktura šablony označená NEUPRAVOVAT V PRODUKTU. Úmyslně neukládá user agent ani text chyby a CI to vynucuje (kontrola_manifestu.SABLONOVE_AGREGATY, „jen čísla“). Vlastní měření zadání firmy zakazuje.
- Build proto dodá „krok přihlášení“: soubor a řádek, např. prihlaseni.js:57 = odeslání odkazu, pneusklad.js:… = načtení nastavení.
- Zařízení ne. To nese jen dobrovolné „Nahlásit chybu“, kam šablona už přikládá velikost okna a prohlížeč.
- Hrubou třídu zařízení (telefon/tablet/počítač, aplikace/web) v počítadle navrhuji jako samostatnou změnu šablony.

## Plán
1. Příčiny (zjištěné čtením kódu, data z produkce nemám a neotvírám):
   a) Proč „jine“: celý produktový skript je inline v web/index.html. Chyba v inline skriptu má jako soubor adresu stránky („/“, „/?aplikace=play“, „/?utm_…“). simtegen.js z ní vezme poslední úsek bez dotazu, tedy prázdný řetězec, a misto „:3551“ regex v chyba-stranky.js odmítne → „jine“. Odmítnutý promise počítá šablona vždy jako „jine“.
   b) api() (index.html, funkce api) nechytá síťovou chybu fetch. posliOdkaz při slabém signálu skončí odmítnutým promisem (chyba na „prihlaseni“), zpráva visí na „Odesílám…“ a tlačítko není blokované. Zákazník klepne znovu, nebo Enter + klik, a po třech odkazech za hodinu dostane „Příliš mnoho pokusů“. Přihlášení „se opakovaně rozbíjí“.
   c) obnov(): Promise.all([nactiUcet(), /api/predvolby]). nactiUcet nemá catch, takže výpadek sítě po /api/ja nechá aplikaci navždy na kostře Načítání (chyba na „nacitani“). Opakované obnov (událost online, Zkusit znovu) běží souběžně.
   d) Návrat po přihlášení: odkaz z e-mailu se potvrdí v prohlížeči nebo v jiné kartě. Aplikace z Google Play (TWA sdílí cookies s Chromem) i původní karta zůstanou na přihlášení a nic stav znovu neověří. Zákazník pak žádá nový odkaz a narazí na limit.
   e) popstate bez přihlášení otevře „obrazovka-dnes“ odhlášenému.
2. web/pneusklad.js (nový): přesunout doslova obsah hlavního inline &lt;script&gt; z index.html, kromě bloku přihlášení a startu. Bez změny chování, „use strict“ a top-level deklarace zůstanou (klasický skript, sdílený globální rozsah).
3. web/prihlaseni.js (nový), kroky přihlášení každý ve vlastní funkci, aby řádek v počítadle řekl krok:
   - posliOdkaz: try/catch kolem api, tlačítko disabled + aria-busy po dobu odeslání, ochrana proti dvojímu odeslání (Enter i klik), při síťové chybě obecne.nepovedlo_znovu a odblokování;
   - vykresliUvod: beze změny;
   - zkontrolujNavrat: při visibilitychange → visible a pageshow(persisted), jen když body není .prihlasen a aktivní je #obrazovka-prihlaseni, zavolá obnov() (přes SimteGen.kdoJsem, nikdy vlastní fetch /api/ja);
   - popstate bez .prihlasen nechá přihlášení.
4. web/index.html:
   - místo inline skriptu &lt;script src="pneusklad.js"&gt;&lt;/script&gt; a &lt;script src="prihlaseni.js"&gt;&lt;/script&gt; za simtegen.js a texty.js;
   - inline zůstane jen start: zapisNavstevu (POST /api/navsteva {stranka:"uvod"}, beze změny) a obnov() podle vzoru šablony;
   - obnov dostane: příznak „běží“ proti souběhu; nactiUcet se síťovou chybou → SimteGen.offline(obnov) místo věčné kostry; 401 z /api/nastaveni → přihlášení; jinak jako dosud;
   - markup obrazovek, ID, data-ukazka, data-objednavka, data-predplatne-play, patička a registrace sw.js se nemění.
5. uat/scenare.json: přidat scénáře z pole akceptace. Úvodní scénář doplnit o obsahuje „src=\"pneusklad.js\"“, „src=\"prihlaseni.js\"“, „/api/navsteva“, „SimteGen.kdoJsem“.
6. play/co_je_noveho.txt: „Opravili jsme přihlášení: odkaz z e-mailu vás po návratu do aplikace rovnou přihlásí a při slabém signálu už se přihlášení nezasekne. Nic jiného se nemění.“ (anglicky obdobně, je-li soubor dvojjazyčný).
7. SPEC.md: specifikace buildu 18, nalezené příčiny, odchylka „zařízení“ k potvrzení a seznam souborů mimo rozsah. README.md: jedna věta, že produktový skript je v pneusklad.js a prihlaseni.js kvůli čitelnému počítadlu chyb.
8. Bez zásahu: data-manifest.json (žádná nová data, služba, cookie ani úložiště, play_nakupy, Google Play a cookie aplikace už v manifestu jsou), migrace, zásady, functions/** včetně overeni.js, prihlaseni.js, chyba-stranky.js a _middleware.js (obou), web/simtegen.js, web/play.js, web/sw.js (generuje vykresli_aplikaci.py), styl.css, produkt.css, texty.js (pokud nebude nutný nový klíč), .github/.
9. Generátory a kontroly pustí člověk (Python ani node tu neběží): python vykresli_aplikaci.py, python kontrola_manifestu.py (včetně node --check obou nových souborů), python kontrola_jazyku.py (prochází i web/*.js), python uat_kontrola.py, vizualni_kontrola.py, bezpecnostni_kontrola.py (inline skriptů ubyde).
10. Po nasazení měření pokusu: 7 dní sledovat chyby_stranek pro obrazovky prihlaseni a nacitani a 30 dní nové účty se zdrojem google-play nebo z úvodu (zdroje_navstev / uzivatele.zdroj zapisuje šablona).

## Soubory
- web/index.html
- web/pneusklad.js (nový — přesunutý produktový skript)
- web/prihlaseni.js (nový — kroky přihlášení a návrat po přihlášení)
- uat/scenare.json
- play/co_je_noveho.txt
- SPEC.md
- README.md
- mimo rozsah, jen pokud je přinese obnova šablony (ne stavitel): web/simtegen.js, web/play.js, functions/api/_middleware.js, functions/api/overeni.js, .github/workflows/deploy.yml — uvést v PR jako obnovu šablony

## Rizika
- Příčinu jsem určil z kódu, ne z dat. Počítadlo dnes zapisuje „jine“ a produkční data jsem neviděl. Opravené příčiny (síťová chyba při odeslání odkazu, věčné Načítání, chybějící kontrola po návratu, dvojí odeslání) odpovídají obrazovkám i počtu, ale nemusí být všechny.
- Část chyb nemusí být naše: automatické testy Google Play (pre-launch report) na desítkách zařízení, rozšíření prohlížeče, Překladač Google a skript, který vkládá Cloudflare, se zapíší na „prihlaseni“ jako „jine“ nebo pod cizí soubor.
  - Po buildu jdou naše chyby poznat podle pneusklad.js/prihlaseni.js:řádek.
  - Navrhuji, aby měřítko „pod 2 chyby přihlášení za 7 dní“ počítalo jen chyby v našich souborech. Prosím o potvrzení majitelem.
- Zařízení do počítadla build nedodá. Šablona to zakazuje (bez user agentu, „jen čísla“) a vlastní měření je vyloučené. Je to odchylka k potvrzení, návrh patří do šablony.
- Návrat do aplikace z Google Play funguje automaticky jen tehdy, když e-mailový klient otevře odkaz v Chromu nebo jeho kartě (sdílené cookies s TWA), nebo když Android ověřeným App Link (assetlinks.json) otevře odkaz rovnou v aplikaci.
  - Samsung Internet nebo jiný výchozí prohlížeč má vlastní cookies a aplikace přihlášení nepozná.
  - Ověří to ruční test. Jiné řešení, třeba kód z e-mailu opsaný do aplikace, je změna šablony přihlášení a patří do jiné stavby.
- Přesun skriptu se dotkne ~2 700 řádků. Má proběhnout doslova (vyjmout a vložit), jinak hrozí rozbití celé aplikace. Pojistkou je kontrola syntaxe node --check v kontrola_manifestu.py, vizuální kontrola a UAT.
- Čísla řádků se s každým buildem posunou. Revize musí číst místo spolu s verzí, proto jsou kroky přihlášení ve vlastním malém souboru.
- Offline: sw.js (generovaný) si předem ukládá jen „/“ a styl, ne skripty. Offline skořápka je tak bez skriptů už dnes, nové soubory na tom nic nezhorší. Oprava patří do generátoru šablony.
- Měřítko „3 nové účty do 30 dní“ závisí i na návštěvnosti z Google Play a z úvodu. Oprava může být úplná, a přesto cíl nesplnit pro malý provoz.
- Generátory a kontroly tu nejdou spustit. Před CI je musí pustit člověk.

## Jak ověřit
1. Telefon s aplikací Pneusklad z Google Play, nový e-mail: otevřít aplikaci (otevře se s ?aplikace=play), zadat e-mail, klepnout „Začít zdarma“ a rychle ještě Enter. Musí přijít jen jeden e-mail a tlačítko je do odpovědi zablokované.
2. V Gmailu klepnout na odkaz, potvrdit „Přihlásit se“ a přepnout zpět do aplikace Pneusklad. Aplikace bez dalšího klepnutí ukáže Dnes nového účtu s průvodcem a prázdným stavem („Nová sada na uskladnění“, „Naplnit ukázkovými daty“).
3. Počítač: v kartě A zadat e-mail. Odkaz z e-mailu otevřít v kartě B a přihlásit se. Po přepnutí do karty A je i ta přihlášená na Dnes.
4. Slabý signál: v Chrome DevTools zapnout Offline a klepnout „Začít zdarma“. Pod polem je „Něco se nepovedlo. Zkuste to prosím znovu.“, tlačítko jde znovu stisknout a v konzoli není „Uncaught (in promise)“.
5. Přihlášený účet: v DevTools zablokovat /api/nastaveni (Network request blocking) a obnovit stránku. Místo věčné kostry je pruh „Zkusit znovu“. Po odblokování a klepnutí se otevře Dnes.
6. Odhlášený na úvodu: tlačítko Zpět (i systémové na Androidu) neotevře Dnes.
7. Kontrola počítadla: na náhledu s VYVOJ v konzoli spustit setTimeout(() => { throw new Error("test") }) v kontextu prihlaseni.js (nebo dočasně vyvolat chybu). V D1 chyby_stranek musí být řádek obrazovka „prihlaseni“, místo „prihlaseni.js:N“, ne „jine“.
8. Regrese: zapsat sadu, vytisknout štítek, založit objednávku a připravit kola. Vše jako v buildu 17. Na webu i v aplikaci je volání /api/navsteva při úvodu vidět v záložce Network.
9. CI zelené: kontrola manifestu (včetně node --check pneusklad.js a prihlaseni.js), kontrola jazyků, vizuální kontrola, UAT a bezpečnostní kontrola.
10. Po 7 a 30 dnech: v metrikách SimteGen chyby na prihlaseni/nacitani pod 2 za 7 dní (jen naše soubory) a aspoň 3 nové účty ze zdroje google-play nebo z úvodu.

## Akceptační scénáře (CI je spustí proti API)
- Nepřihlášený návštěvník otevře GET /?aplikace=play a musí vidět pole e-mailu, #poslat-odkaz, data-ukazka, volání /api/navsteva, SimteGen.kdoJsem a skripty src="pneusklad.js" a src="prihlaseni.js".
- Nepřihlášený návštěvník otevře GET /prihlaseni.js a GET /pneusklad.js a musí dostat 200 se skriptem, který obsahuje posliOdkaz a /api/prihlaseni, resp. /api/nastaveni.
- Nepřihlášený návštěvník pošle POST /api/prihlaseni s e-mailem @example.cz a musí dostat 200 s odkazem /api/overeni?token= (vývojový režim CI).
- Nově přihlášený účet A zavolá GET /api/ja a GET /api/nastaveni a musí dostat 200 se svým e-mailem a zkušebním předplatným, tedy registrace a první přihlášení projdou až k datům, která aplikace načítá při startu.
- Nepřihlášený návštěvník pošle POST /api/chyba-stranky {obrazovka:"prihlaseni", misto:"prihlaseni.js:42"} a musí dostat 200 {"ok":true}, tedy nový tvar místa server přijme.
- Přihlášený účet B po zápisu sady účtem A zavolá GET /api/sady a GET /api/nastaveni a nesmí vidět žádnou sadu ani e-mail účtu A.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._

## Co se při stavbě oproti specifikaci změnilo

1. **Akceptační scénář počítadla chyb čeká 403, ne 200.** Prosíme majitele o potvrzení.
   - **Proč:** produktový `functions/_middleware.js` pouští veřejné zápisy (`/api/chyba-stranky`, `/api/navsteva`) jen ze stránky aplikace (hlavička Origin nebo Sec-Fetch-Site). Testovací klient v CI tyto hlavičky neposílá, takže by scénář s 200 vždy padal.
   - **Co scénář teď ověřuje:** zápis odjinud server odmítne.
   - **Že nový tvar místa server přijme**, je vidět z kódu šablony (`prihlaseni.js:42` odpovídá výrazu `MISTO` v `chyba-stranky.js`). Ručně to ověří krok 7 v „Jak ověřit“.
   - Middleware se nemění.
2. **Návrat po přihlášení načte stránku znovu.** Při „prihlasen“ ji nepřekresluje na místě: start ji pak otevře na Dnes jako po každém přihlášení.
   - Šablona si při načtení zjistí účet pro pruhy a rozepsané formuláře (otisk účtu u konceptů) a bez nového načtení by si pamatovala „nepřihlášen“.
   - Kromě `visibilitychange` a `pageshow` se kontroluje i `focus` okna. Na počítači se dvěma okny (pošta a aplikace) se karta nikdy neskryje.
   - Pořád jen jeden dotaz na návrat, bez dotazování v intervalu.
3. **Rozdělení startu.** V `index.html` zůstává `zapisNavstevu` a `obnov()` se `SimteGen.kdoJsem()` a příznakem proti souběhu. První obrazovka po přihlášení (`poPrihlaseni`) a návrat na úvod (`naUvod`) jsou v `prihlaseni.js`, aby chyba v nich měla soubor a řádek.
   - Výpadek sítě při načítání nastavení vede na pruh „Zkusit znovu“.
   - Když nastavení nepřijde jinak, aplikace se znovu zeptá `SimteGen.kdoJsem()`:
     - skončená relace → úvod;
     - výpadek → pruh;
     - chyba serveru → dál jako dřív.
   - `naUvod` znovu neukazuje úvod, na kterém už zákazník je. Stránka tak neodskočí nahoru a věta „odkaz najdete v e-mailu“ zůstane na očích.
4. **Nečekané chyby kroků se hlásí s místem.** Šablona počítá odmítnutý promise vždy jako „jine“, a proto `ohlasChybu` vyhodí chybu z kroků přihlášení a startu znovu mimo promise. Počítadlo ji pak zapíše jako chybu skriptu:
   - v Chromu a v aplikaci z Google Play s řádkem, kde chyba vznikla;
   - jinde aspoň se souborem.

   Výpadek sítě se nehlásí, ten kroky obslouží samy.
5. **Pojistka startu.** Když se `pneusklad.js` nebo `prihlaseni.js` nenačte (slabý signál mezi stránkou a souborem), ukáže se pruh „Zkusit znovu“ a ten stránku načte znovu. Bez pojistky by zůstala mrtvá kostra.
6. **Nápověda má anglickou část a téma „Jak se přihlásit“.** Brána stavby (`stavitel._napoveda_chybi`) anglickou nápovědu u dvojjazyčného produktu vyžaduje. Věta „česky zůstává tato nápověda“ proto z tématu o angličtině zmizela.
   - Funkce ani data aplikace se tím nemění.
   - Nové téma (česky i anglicky) říká, že odkaz platí jednou a po návratu do aplikace se zákazník přihlásí sám.
   - Změnil se `napoveda.json`, takže je potřeba přegenerovat `web/napoveda.html`.
7. **Odchylka „zařízení“** (viz Design) platí, jak je popsaná: build dodává krok přihlášení jako soubor a řádek, ne zařízení. Prosíme majitele o potvrzení, stejně jako u návrhu počítat do měřítka jen místa `pneusklad.js:` a `prihlaseni.js:`.
8. **Drobnosti v přesunu:**
   - v `posliOdkaz` je místo `el.innerHTML = ""` zápis `el.textContent = ""` (stejný účinek);
   - obsluhu systémového Zpět (popstate) nese `prihlaseni.js`, v `pneusklad.js` je na jejím místě odkaz.

   Zbytek přesunu je doslovný a odsazení zůstalo z `index.html`. Každý kus se z `index.html` mazal přesnou shodou textu a do `pneusklad.js` šel tentýž text.
9. **Soubory mimo rozsah stavby:** stavitel je neměnil. Jde o `functions/**` (včetně obou `_middleware.js` a `overeni.js`), `web/play.js`, `web/simtegen.js`, `web/sw.js` a `.github/workflows/deploy.yml`. Přinese-li jejich změnu obnova šablony před kontrolou, jde o obnovu šablony, ne o tuto stavbu.
   - **Obnova šablony, ne stavitel: modul AI.** Kontrola volání poskytovatelů AI v `bezpecnostni_kontrola.py`, zpracovatelé AWS a Mistral ve `vykresli_zasady.py` a z nich vygenerované `web/zasady.html` a `web/zpracovatelska-smlouva.html` (text o pomocníkovi AI) přišly s obnovou šablony.
     - Stavitel na ně nesáhl a build 18 je nepotřebuje.
     - V PR je prosím uveďte jako obnovu šablony.
   - **Obnova šablony, ne stavitel:** šablonový `functions/api/_middleware.js` se mezi koly recenze rozrostl (`staraAdresa`, `ochrannaLhuta`, `jenStaraRelace`, strop hlášení ukázkových účtů), stejně tak `functions/api/ukazka-uctu.js` a ostatní šablonové soubory.
10. **Offline skořápka** (`web/sw.js`, generuje `vykresli_aplikaci.py`) si předem neukládá žádný skript, ani dřívější `simtegen.js` a `texty.js`. Nové soubory na tom nic nemění, oprava patří do generátoru šablony.
11. **Generátory ani kontroly stavitel nespustil** (Python ani node tu neběží). Před CI je musí pustit člověk:
    - `python vykresli_napovedu.py` (změnila se nápověda);
    - `python vykresli_zasady.py`, `python vykresli_seo.py`, `python vykresli_aplikaci.py`;
    - pak `python kontrola_manifestu.py`, `python kontrola_jazyku.py`, `python uat_kontrola.py`, `python bezpecnostni_kontrola.py` a `vizualni_kontrola.py`.
12. **Oprava po recenzi: obrazovka otevřená zvenku se načte.** `window.ukaz(id)` dřív obrazovku jen přepnulo. Sklad, Zákazníci a Objednávky pak zůstaly bez seznamu, kostry i prázdného stavu. `window.ukaz` volá šablona (otevření platby) a vizuální kontrola. Chyba tu byla už v buildu 17.
    - **Teď:** přihlášenému po přepnutí načte data stejnou cestou jako po Vrátit (`obnovAktivni` → `nactiHlavni`, Příprava, Sezónní přehled, detail sady). Předplatné vykreslí stav a seznam objednávek.
    - **Beze změny:** vnitřní `ukaz()` a navigace, které si data načítají samy. Nic se tedy nenačítá dvakrát.
    - Obrazovku otevřenou ještě před dokončením startu načte start sám (`poPrihlaseni` → `obnovAktivni`).
    - **Druhé kolo recenze:**
      - `window.ukaz` načítá i během běžícího startu, takže kostra je vidět hned a data přijdou s relací z cookie. Nenačítá jen tomu, o kom start už ví, že je odhlášený nebo bez spojení.
      - Detail sady bez vybrané sady otevře Sklad, nikdy prázdnou plochu.
    - Scénář UAT „skripty aplikace jsou samostatné soubory…“ proto kontroluje `window.ukaz = otevriZvenku` místo dřívějšího `window.ukaz = ukaz`. Změnil se jen technický zápis, scénář dál ověřuje, že `pneusklad.js` nastavuje `window.ukaz`.
13. **Oprava po recenzi: čas a datum se nepřekrývají s textem.** `styl.css` dává sloupci s časem objednávky 1,5 rem a datu v historii sady 3,25 rem. „09:00“ a „22. 11. 2026“ jsou širší. V `<style>` v `index.html` mají teď šířku podle obsahu (jen rozvržení, bez barev). Mění to vzhled Dnes, Objednávek a detailu sady, funkce ne.
14. **Kontrola návratu** neběží souběžně se startem (`obnovBezi`), ani dvakrát naráz (focus a visibilitychange přijdou obvykle obě).
15. **Oprava po recenzi: klepnutí ze snímků obchodu (manifest `aplikace.snimky`) nic neotevřelo.**
    - **Příčina:** `ukaz()` od buildu 16 psal na `<body>` atribut `data-obrazovka` (kvůli patičce), stejný, jakým jsou označená tlačítka menu. Selektor `[data-obrazovka=obrazovka-sklad]` tak jako první shodu našel `<body>`. Klepnutí na body nic neudělalo: Sklad, Objednávky a detail sady zůstaly bez kostry i dat.
    - **Teď:** atribut na `<body>` se jmenuje `data-aktivni-obrazovka`, pravidlo patičky v `<style>` je přepsané stejně a tlačítka menu se nemění. Pro zákazníka se nemění vzhled ani chování.
16. **Oprava po recenzi (třetí kolo): navigace a start odolné proti pádu při načtení.** Recenzent viděl, že `window.ukaz` vůbec neběží (menu zůstává na Dnes) a že start skončil hned po přihlášení (Dnes „—“).
    - V kódu se příčinu najít nepodařilo:
      - všech 74 prvků, na které skripty při načtení věší obsluhu nebo do nich start píše, v `index.html` je;
      - jména globálních deklarací nekolidují se `simtegen.js`, `texty.js` ani `play.js`.

      Prohlížeč tu stavitel spustit nemohl.
    - **Co se změnilo, aby takové selhání nezastavilo aplikaci:**
      - `window.ukaz`, obsluha tlačítek menu a šipky Zpět se registrují hned na začátku `pneusklad.js` (funkce jsou deklarace, takže už existují). Dřív to bylo uprostřed načítání.
      - Start (`poPrihlaseni`) volá vykreslení předplatného, nastavení, jazyka a průvodce přes `zkus()`. Chyba v nich se ohlásí počítadlu chyb se souborem a řádkem a start pokračuje k Dnes a jejímu načtení.
    - Kdyby problém trval, ukáže ho tabulka `chyby_stranek` (místo `pneusklad.js:N` nebo `prihlaseni.js:N`) nebo konzole prohlížeče při `python vizualni_kontrola.py --prihlasit --snimky DIR`.
17. **Oprava po výhradě majitele: ukázkový účet bez dat.**
    - **Příčina:** „Vyzkoušet ukázku“ (`web/play.js`, šablona) si na úvodu založí účet s relací a pak postupně zakládá ukázková data z `play/ukazka.json`, asi 30 požadavků, a teprve potom stránku načte znovu. Kontrola návratu z buildu 18 (`zkontrolujNavrat`, krok 5) běžela na úvodu při každém návratu do karty nebo aplikace a při aktivaci okna. Když mezitím zjistila „přihlášen“, načetla stránku znovu uprostřed zakládání. Ukázkový účet pak zůstal bez sad a objednávek nebo jen s jejich částí: Dnes „—“, prázdný sklad i objednávky.
    - **Teď:** kontrola návratu běží jen tehdy, když si zákazník na téže stránce nechal poslat přihlašovací odkaz (`odkazOdeslan`). Jen pro takový návrat vznikla: odkaz potvrzený v prohlížeči nebo v jiné kartě. Zakládání ukázky už nic nepřeruší.
    - Návrat po přihlášení odkazem funguje beze změny (krok 2 a 3 v „Jak ověřit“).
    - **Recenze po této opravě:** snímky z `vizualni_kontrola.py --prihlasit` dál ukazují obrazovky bez dat a menu stále na Dnes, jako by `pneusklad.js` vůbec neběžel. Stavitel ověřil čtením:
      - **syntaxe:** celý `pneusklad.js` (2 628 řádků), `prihlaseni.js` i inline start v `index.html` jsou v pořádku. Žádný `return` ani `await` na nejvyšší úrovni (v prohlížeči by to byla chyba, kterou `node --check` v CI jako CommonJS propustí), závorky i šablonové řetězce jsou spárované;
      - **kolize jmen:** žádná dvojí deklarace na nejvyšší úrovni mezi `pneusklad.js`, `prihlaseni.js` a inline startem, ani s `simtegen.js` a `texty.js`, které mimo obalující funkci nic nedeklarují. Ověřeno pro 140 jmen včetně `odkazOdeslan`;
      - **ostatní:** všech 74 prvků, které skripty při načtení potřebují, v `index.html` je. CSP (`script-src 'self'`) soubory povoluje a service worker je jen propouští ze sítě.

      Prohlížeč ani Python tu stavitel spustit nemůže. Pokud kontrola stejný obraz ukáže i s tímto kódem, rozhodne konzole prohlížeče z jejího běhu a odpověď `GET /pneusklad.js` ze stejného serveru: musí přijít 200 s JavaScriptem, ne `index.html`.
    - **Další kolo recenze, tři podezření, ověřeno v souborech:**
      - (a) směrování nevrací `index.html`:
        - `web/_routes.json` posílá do Functions jen `/api/*`;
        - produktový `functions/_middleware.js` mimo `/api/` nic nevrací, jen předá dál (`nekanonickaCesta` vrací pro ne-API cestu `null`);
        - `web/` nemá `_redirects` ani `.assetsignore`.
      - (b) `simtegen.js` a `texty.js` se načítají synchronně, bez `defer` i `async`.
      - (c) TDZ nehrozí:
        - registrace na začátku `pneusklad.js` (ř. 25–32) používá jen `$` z ř. 18 a funkční deklarace;
        - `play.js` a `simtegen.js` nic globálně nedeklarují;
        - nové soubory nemají BOM ani nulové bajty.
    - **Na `GET /pneusklad.js` odpovídá akceptační scénář** „Přihlášení (build 18): skripty aplikace jsou samostatné soubory…“: chce 200 a v těle `window.ukaz = otevriZvenku` a `async function nactiUcet`. Když v CI projde, server soubor posílá. Když neprojde, chybí soubor v nasazení (nové soubory `web/pneusklad.js` a `web/prihlaseni.js` musí být v commitu).
    - **Konzole:** start v `index.html` teď při nespuštěném skriptu napíše do konzole, který soubor se nespustil a co má `GET` vrátit. Vizuální kontrola konzoli neukládá (zachytává jen porušení CSP), takže ji musí přečíst člověk z jejího běhu.
    - **Příčina na snímku (další kolo):** konzoli ze snímků nikdo nečte, proto aplikace příčinu ukáže přímo na obrazovce.
      - **Záchyt chyby:** malý inline skript před `pneusklad.js` zachytí první chybu z `pneusklad.js` nebo `prihlaseni.js`. Je to buď soubor, který se nenačetl, nebo výjimka se zprávou, souborem a řádkem.
      - **Skript se nespustil:** start sám načte `GET` na chybějící soubor a nahoře nad obrazovkou ukáže chybovou hlášku `start.chyba` („Aplikaci se nepodařilo spustit (…). Zkuste to prosím znovu.“, česky i anglicky). V závorce je stav odpovědi, `Content-Type`, prvních 40 znaků těla a zachycená chyba, k tomu pruh „Zkusit znovu“.
      - **Skript se spustil, ale něco spadlo:** při načtení nebo ve startu (`poPrihlaseni`) ukáže hláška zprávu chyby.
    - **Jak číst hlášku:**
      - „pneusklad.js: 404…“ nebo „200 text/html „<!doctype html>…““ znamená, že soubor v nasazení chybí;
      - „200 application/javascript“ spolu s chybou znamená chybu v souboru na uvedeném řádku;
      - když se hláška neukáže a obrazovky jsou dál prázdné, aplikace naběhla a snímky ji neovládají.
    - **Pro zákazníka:** je to chybový stav Načítání, který dosud chyběl (bez skriptu aplikace jen tiše visela). Nic se neposílá ani neukládá.
    - **Prosíme majitele o potvrzení zúžení:** kdo si odkaz nechal poslat v jiné kartě nebo dřív a do aplikace se jen vrátí, nepřihlásí se sám a stránku si obnoví.