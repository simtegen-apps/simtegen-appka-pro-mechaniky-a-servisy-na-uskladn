# Specifikace — build 27

Údržba bez nové funkce. Všechny nahlášené soubory jsou veřejné endpointy šablony. Výjimku podle jména dostanou od auditu C-03 jen tehdy, když jejich obsah odpovídá otisku v otisky_sablony.json. Nálezy vznikly, když kontrola běžela bez souboru otisků (je nový a nesledovaný) nebo proti obsahu bez známého otisku. Oprava: dokončit obnovu šablony a ověřit, že obsah těch souborů je přesně ze šablony. Strážce přihlášení se nepřidává a verejna_api se nemění. Produkt, data, texty i obrazovky zůstávají beze změny.

## Placená hodnota (proč přijde druhý nákup)
Beze změny: Standard 129 Kč měsíčně za provozovnu za evidenci, čí kola kde leží, za tisk štítků a za objednávky s připomínkou přípravy kol. Druhý nákup přichází každou sezónu, kdy servis kola fyzicky skladuje. Tato údržba drží produkt v CI nasaditelný, aby platící servisy nepřišly o opravy a nové verze.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová: pryž a výstražné štítky v dílně). Kontrast na papíře #f6f4ef je asi 4,7:1, tedy ≥ 4,5:1. Žádná obrazovka, text, třída ani barva se nemění. web/styl.css, web/produkt.css, DESIGN.md, web/texty.js ani web/index.html se neupravují (zadání: „oprav přesně tyto nálezy a nic dalšího“).

TYPY OBRAZOVEK zůstávají podle SPEC buildů 23 a 24:
- Přehledy: Dnes, Sklad, Zákazníci, Zákazník, Sada, Objednávky, Příprava kol, Sezónní přehled, Tým, Účet a data, Předplatné, Nastavení, Kontakt a nahlášení obsahu.
- Formuláře a kroky: Nová sada, Nová objednávka, Převést seznam.
- Úvod a přihlášení.
Zákazník nic neskládá ani nekreslí, takže nástroj (výkres) nevzniká.

HLAVNÍ AKCE beze změny: Dnes „Připravit kola“, Sklad „Nová sada“, Objednávky „Nová objednávka“, Nastavení „Uložit nastavení“.

NAVIGACE beze změny: 4 položky (Dnes · Sklad · Objednávky · Nastavení). K placené hodnotě (sada, štítek) se dostanete na 1–3 klepnutí.

ROZLOŽENÍ beze změny:
- telefon: jeden sloupec a spodní lišta;
- tablet 768–1199: .mrizka se seznamem vlevo a detailem vpravo;
- notebook ≥ 1200: obsah do 1200 px.

STAVY (prázdný s .prazdno a data-ukazkova-data, načítací .kostra, chybový .hlaska.chyba, offline přes SimteGen.offline) se nemění.

Úprava se dotýká jen serverových souborů šablony, ze kterých obrazovky volají:
- úvod: POST /api/navsteva {stranka:"uvod"} musí dál vracet 200;
- odhlášení: POST /api/odhlaseni musí dál fungovat bez strážce;
- přihlašovací obrazovka: hlášení chyby stránky (/api/chyba-stranky) a „Nahlásit chybu“ (/api/nahlasit) musí dál fungovat bez přihlášení.

## Plán
1. DIAGNÓZA (jen čtení)
Seznam nálezů je useknutý. Nahlášené soubory jsou: functions/api/ai/souhrn.js, ai-stav.js, chyba-stranky.js, kontrolni-prihlaseni.js, nahlasit.js, navsteva.js, odhlaseni.js. Podle abecedního pořadí kontroly se nejspíš týká i overeni.js, prihlaseni.js, prostredi.js, provoz.js, schranka-odpoved.js a ukazka.js.
- Všechny patří šabloně, případně modulu AI.
- Všechny jsou ve VEREJNA_API_SABLONY (bezpecnostni_kontrola.py:53).
- Výjimku podle jména ale mají jen tehdy, když jejich sha256 (po CRLF→LF) je v otisky_sablony.json. Zajišťují to kontroly_ze_sablony.py:141 cizi_obsah a :149 bez_vyjimek.
- Každý handler produktu (sady, zakaznici, objednavky, priprava, import-sad, nastaveni, clenove…) strážce !data.uzivatel už má. Kód produktu se tedy neopravuje.

2. CO SE NEDĚLÁ
- Nepřidávat do těchto souborů strážce `if (!data.uzivatel) return json(…, 401)`. Rozbilo by to přihlášení, odhlášení, počítání návštěv a hlášení chyb z přihlašovací obrazovky. Navíc jde o soubory šablony a modulu AI, které se nesmí upravovat.
- Nepřidávat je do verejna_api v data-manifest.json. U souboru, jehož obsah se liší od šablony, odebere bez_vyjimek i VEREJNE_ZAPISY. Každý z nich má onRequestPost, takže by vznikl nový nález „veřejný endpoint (verejna_api) přijímá zápis“.

3. SPUSTIT KONTROLY v aktuálním stromu, kde je infrastruktura šablony už obnovená (otisky_sablony.json, kontroly_ze_sablony.py, bezpecnostni_kontrola.py):
- `python3 kontrola_manifestu.py`
- `python3 -I kontroly_ze_sablony.py --koren .`
Spustit se stejným GITHUB_REPOSITORY jako v CI (simtegen-apps/simtegen-appka-pro-mechaniky-a-servisy-na-uskladn). Jen tak se použije i oddíl „repa“, ve kterém jsou vlastní otisky navsteva.js, odhlaseni.js, overeni.js a prihlaseni.js tohoto produktu.
Očekávání: všechny nálezy „endpoint neověřuje přihlášeného uživatele“ zmizí a mezi upozorněními není „… se liší od šablony“.

4. ZBÝVAJÍCÍ NÁLEZY
Zůstane-li v nálezech nebo v upozornění „se liší od šablony“ některý soubor, je to stará nebo lokálně pozměněná kopie souboru šablony.
- Přepsat ho přesně verzí ze šablony (main), tak jak obnova šablony přepisuje infrastrukturu. Ručně ho neupravovat.
- Porovnat sha256 (LF) s otisky_sablony.json.
- Soubory modulu AI (ai/souhrn.js, ai-stav.js) jen obnovit z modulu, nic v nich neměnit.

5. COMMIT
Commitnout obnovenou infrastrukturu šablony včetně dosud nesledovaných souborů:
- otisky_sablony.json a kontroly_ze_sablony.py (CI je ověřuje proti šabloně);
- functions/api/odstoupeni.js a db/migrace/0980_odstoupeni.sql (entita odstoupeni je v manifestu už deklarovaná).
Obsah těchto souborů neměnit.

6. CO ZŮSTÁVÁ BEZE ZMĚNY
data-manifest.json (žádné verejna_api), migrace produktu, zásady (vykresli_zasady.py jen ověří shodu), web/*, play/ukazka.json, functions/api/_middleware.js a 0910_zdroje.sql.

7. SPEC.MD A README
- SPEC.md nahradit krátkou specifikací této údržby: příčina, proč ne strážce ani verejna_api, ověření.
- Číslo buildu v nadpisu SPEC.md a v README nastavit podle aktuální stavby, ne „24“ z předchozí.
- Projít text, jestli nemluví o jiném buildu.

8. REGRESE
- Znovu spustit kontrola_manifestu.py, uat_kontrola.py a akceptační scénáře proti API.
- Ručně projít úvod, přihlášení, odhlášení a založení sady s tiskem štítku.

## Soubory
- otisky_sablony.json (nový ze šablony, commit beze změny; čte ho kontroly_ze_sablony.py a kontrola_manifestu.py)
- kontroly_ze_sablony.py (nový ze šablony, commit beze změny; spouští ho job kontrola v CI)
- functions/api/odstoupeni.js a db/migrace/0980_odstoupeni.sql (nové ze šablony, commit beze změny)
- jen pokud po kroku 3 zůstanou v nálezech: functions/api/{ai/souhrn,ai-stav,chyba-stranky,kontrolni-prihlaseni,nahlasit,navsteva,odhlaseni,…}.js obnovené přesně ze šablony nebo modulu AI
- SPEC.md, README.md (číslo aktuální stavby, popis údržby)

## Rizika
- Pokud se některý veřejný soubor šablony v produktu kdysi záměrně upravil (vlastní chování), obnova ze šablony tu úpravu vrátí. Před přepsáním porovnat rozdíl. Produktové chování do souborů šablony nepatří, takže by se mělo přesunout jinam, ale to je mimo tuto údržbu a musel by to rozhodnout člověk.
- Lokální kontrola bez GITHUB_REPOSITORY a bez origin v .git/config nepoužije oddíl „repa“. Pak může hlásit navsteva.js nebo odhlaseni.js, i když v CI projdou. Proto spouštět se stejným repem jako CI.
- Seznam nálezů v zadání je useknutý. Rozsah opravy proto určuje skutečný výstup kontroly z kroku 3, ne odhad.
- Vlastní strážce nebo položka ve verejna_api by kontrolu zdánlivě „opravily“, ale rozbily by přihlášení a měření návštěv, nebo by vyrobily nový nález. Výslovně se nedělá.

## Jak ověřit
1. V kořeni repa spustit `GITHUB_REPOSITORY=simtegen-apps/simtegen-appka-pro-mechaniky-a-servisy-na-uskladn python3 kontrola_manifestu.py` a `python3 -I kontroly_ze_sablony.py --koren .`. Ani jedna nesmí hlásit „endpoint neověřuje přihlášeného uživatele“ ani „se liší od šablony“.
2. Na telefonu otevřít https://pneusklad.simtegen.com nepřihlášený.
- V síťovém panelu je POST /api/navsteva s odpovědí 200 {ok:true}.
- Je vidět přihlašovací formulář a „Vyzkoušet ukázku“.
3. Přihlásit se odkazem z e-mailu, otevřít Sklad, založit sadu a vytisknout štítek. Kód sady i náhled štítku vypadají jako dřív.
4. V Nastavení klepnout na Odhlásit. Objeví se přihlašovací obrazovka, ne chyba.
5. Nepřihlášený klepne na „Nahlásit chybu“ na úvodu. Hlášení se odešle bez 401.

## Akceptační scénáře (CI je spustí proti API)
- Nepřihlášený návštěvník — otevře úvodní stránku — POST /api/navsteva {stranka:"uvod"} vrátí 200 a na obrazovce je přihlašovací formulář s tlačítkem „Vyzkoušet ukázku“.
- Přihlášený mechanik účtu A — pošle POST /api/odhlaseni — dostane 200 a následné GET /api/ja vrátí prihlasen: false.
- Nepřihlášený klient — zavolá GET /api/sady — dostane 401 a žádná data sad.
- Mechanik účtu A — založí sadu přes POST /api/sady — vidí ji v GET /api/sady s přiděleným kódem sady.
- Účet B — zavolá GET /api/sady a GET /api/sady/{id sady účtu A} — neuvidí žádnou sadu účtu A (v seznamu chybí, detail nevrátí 200).

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._