# Specifikace — build 42

Objednávka předplatného projde jen tehdy, když částka na obrazovce zákazníka souhlasí s cenou, kterou server spočítá z ceníku. Jinak se nic neuloží ani neodešle, stránka ukáže novou cenu a na objednání čeká na další klepnutí. Z hlavičky zmizí druhá šipka zpět. Ceny, manifest, právní texty, tabulky ani styly se nemění.

## Placená hodnota (proč přijde druhý nákup)
Servis platí za přehled, čí kola kde leží, za štítky a za přípravu kol na zítřek, a předplatné obnovuje, dokud kola skladuje; tato oprava zajistí, že při obnovení nikdy neobjedná za jinou částku, než jakou viděl.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová: pryž a výstražné štítky v dílně), na papíře #f6f4ef má kontrast 4,7:1. web/styl.css, web/produkt.css a DESIGN.md se nemění.

DOTČENÁ OBRAZOVKA 1: Předplatné (typ přehled). Hlavní akce zůstává „Objednávka zavazující k platbě“. Vzhled ani rozložení se nemění, přibude jeden stav:
- Cena se mezitím změnila: tlačítko je neaktivní, dokud se nenačte čerstvý ceník. Pak se přepíše „Celkem k úhradě“ i rozpis.
- Ve stávajícím místě pro zprávy (#pred-zprava) stojí: „Cena předplatného se mezitím změnila, objednávku jsme proto nepřijali. Zkontrolujte prosím cenu a objednejte znovu. Celkem k úhradě: {nová částka}.“ Částka je i ve zprávě, protože na telefonu může být karta s cenou mimo obrazovku.
- Zůstává zvolená varianta, délka, fakturační údaje i obě zaškrtnutí. Samo se nic neobjedná.
- Čerstvý ceník nejde načíst: stávající hláška „Ceník se teď nepodařilo načíst, objednávku jsme proto nepřijali. Zkuste to prosím za chvíli.“ Údaje zůstanou.
- Načítání, prázdná historie a chyba načtení předplatného zůstávají beze změny.
- V aplikaci z Google Play je objednávka dál skrytá.

DOTČENÁ OBRAZOVKA 2: společná hlavička.
- Tlačítko zpět ukáže jednu šipku ze šablony (třída zpet, 18 px, barva textu, takže funguje ve světlém i tmavém režimu).
- Dotyková plocha 44 × 44 px a popis „Zpět“ / „Back“ zůstávají.
- Týká se všech obrazovek se šipkou: Zákazníci, Zákazník, Nová sada, Převést seznam, Sada, Nová objednávka, Příprava kol, Sezónní přehled, Tým, Účet a data, Předplatné.

OSTATNÍ beze změny: obsah všech obrazovek i jejich stavy, úvod s cenou a přihlášením, navigace Dnes · Sklad · Objednávky · Nastavení. Zákazník nic nekreslí, takže obrazovka typu nástroj nevzniká.

ROZLOŽENÍ Předplatného beze změny: na telefonu jeden sloupec s hlavní akcí dole, na tabletu a notebooku stav účtu a objednávka vedle sebe.

## Plán
1. SERVER (functions/api/objednavka.js)
- Hned po výpočtu ceny a kontrole délky, ještě před dotazy do databáze, porovnat Number(telo.cena_czk) s vlastní cenou. Když se liší nebo chybí, vrátit 409 s kódem „cena_se_zmenila“ a textem: „Cena předplatného se mezitím změnila, objednávku jsme proto nepřijali. Zkontrolujte prosím cenu a objednejte znovu.“
- Převod přes Number je nutný: scénáře posílají uloženou hodnotu jako text.
- Částka z prohlížeče se jen porovná. Ukládá se, posílá e-mailem i vrací dál jen částka spočítaná serverem.
- Neznámá varianta a špatná délka zůstávají 422, chybějící varianta v ceníku 409, výpadek ceníku 503.
- Opravit komentář, který říká, že z prohlížeče chodí jen varianta a délka.

2. STRÁNKA (web/pneusklad.js)
- vykresliCenik si uloží celkovou částku, kterou právě vypsala do „Celkem k úhradě“. Objednávka pošle v cena_czk tuto uloženou hodnotu jako číslo, nepočítá ji znovu při klepnutí.
- Při kódu cena_se_zmenila nechat tlačítko neaktivní a načíst čerstvý ceník přes SimteGen.kdoJsem() a prevezmiCenik.
- POZOR: prevezmiCenik nastaví variantu a délku na výchozí. Těsně před voláním si proto zapamatovat zvolenou variantu a délku a po něm je vrátit, pokud varianta v ceníku pořád je. Jinak by zákazník se Sezónním vstupem najednou viděl Standard.
- Překreslit ceník, ukázat hlášku a za ni přidat stávající text pred.celkem s novou částkou. Teprve pak tlačítko povolit. Objednávka se sama neopakuje.
- Když čerstvý ceník nepřijde, ukázat stávající text chyba.cenik_nedostupny.
- Na fakturační údaje a zaškrtnutí nesahat.
- Novou hlášku přidat do HLASKY_SERVERU a opravit komentář u odeslání.

3. TEXTY (web/texty.js): jeden nový klíč chyba.cena_se_zmenila
- Česky stejné znění jako server.
- Anglicky: „The subscription price has changed in the meantime, so we did not accept the order. Please check the price and order again.“

4. ŠIPKA ZPĚT (web/index.html)
- Z tlačítka #hlavicka-zpet odstranit vnořené <svg>. Třídy, id, aria-label i data-t-aria-label nechat.
- Prohledáno: třídu zpet nemá v aplikaci žádný jiný prvek, takže dvojitá šipka jinde nevzniká. „Zpět“ v průvodci Nová sada a v návodu jsou jen textová tlačítka. Při stavbě to potvrdit na obrazovkách.

5. SCÉNÁŘE (uat/scenare.json), bez konkrétní částky
- Správnou cenu si scénář uloží z GET /api/ja: cenik.varianty.0.cena je Standard, cenik.varianty.1.cena Sezónní vstup. Krok musí běžet jako „nikdo“. Kdyby běžel jako účet A, kontrola oddělení účtů by slovo „standard“ mylně hlásila jako únik dat.
- Nový scénář hned za „Cena jen z ceníku (build 41)“, účet B: cena „{cena}1“ (vždy jiná než platná) = 409 a cena_se_zmenila; bez ceny totéž; měsíční cena u šesti měsíců totéž; výpis objednávek je prázdný; správná cena za 1 měsíc = 200; objednávku zrušit, aby navazující scénář účtu B prošel.
- Stávající úspěšné objednávky (Standard, Sezónní vstup, souhlas spotřebitele účtů A i B) doplnit o správnou cenu, jinak by nově skončily 409. Standard v nich zkrátit na 1 měsíc, protože scénář neumí násobit, a upravit i kontrolu výpisu.
- Druhá objednávka při otevřené první: poslat správnou cenu a navíc ověřit slovo „rozpracovanou“, aby test neprošel kvůli jiné chybě 409.
- Účet A nesmí poslat žádnou další úspěšnou objednávku, limit tří za 24 hodin už vyčerpá.
- Texty: /texty.js obsahuje českou i anglickou hlášku. Úvodní stránka obsahuje hlavicka-zpet a neobsahuje kresbu staré šipky „M14 6l-6 6 6 6“.

6. DOKUMENTACE
- README, oddíl o ceníku: jedna odrážka o cena_czk a kódu cena_se_zmenila.
- SPEC.md nahradit touto specifikací s číslem aktuální stavby v nadpisu i v README a ověřit, že text nemluví o jiné.
- play/co_je_noveho.txt: „Šipka zpět v hlavičce se už nekreslí dvakrát. Evidence pneu, štítky, objednávky i vaše data zůstávají beze změny.“ Kontrolu ceny neuvádět: objednávka na fakturu se v aplikaci z Google Play nesmí ukazovat.

7. KONTROLY
- Spustit kontrola_manifestu.py, kontrola_jazyku.py, uat_kontrola.py, bezpecnostni_kontrola.py a vizualni_kontrola.py.
- Ověřit, že se nezměnily web/cenik.json, data-manifest.json, zásady, podmínky, migrace ani styly.

DATOVÝ MODEL beze změny: žádná nová tabulka, pole, migrace, retence, příjemce ani cookie. objednavky_predplatneho.cena_czk dál ukládá cenu spočítanou serverem. Nevzniká nové zpracování údajů, takže ani nové datum účinnosti.

## Soubory
- functions/api/objednavka.js (porovnání ceny, 409)
- web/pneusklad.js (odeslání zobrazené ceny, nové načtení ceníku, hláška)
- web/texty.js (jeden klíč česky a anglicky)
- web/index.html (odstranění SVG z #hlavicka-zpet)
- uat/scenare.json
- play/co_je_noveho.txt
- README.md
- SPEC.md

## Rizika
- Stránka otevřená ještě před nasazením cenu neposílá. Objednávka z ní skončí 409, i když se ceník nezměnil, a pomůže až nové načtení stránky. Týká se to jen chvíle kolem nasazení a nikdo při tom neobjedná za špatnou cenu.
- Obecné pravidlo firmy říká, že scénáře objednávají bez cena_czk. Zadání majitele ale při chybějící ceně žádá 409, proto mají scénáře cenu načtenou z ceníku. Žádná částka v nich není.
- Úspěšnou objednávku Standardu na více měsíců scénáře neověří, protože neumějí násobit. Ověří jen odmítnutí měsíční ceny u šesti měsíců. Delší období je nutné vyzkoušet ručně.
- Překreslení ceny, zachování údajů a neaktivní tlačítko jsou chování stránky, které testy API nevidí. Je nutné projít ruční postup v ověření.
- Šablona má v functions/api/_middleware.js podobnou kontrolu s kódem cenik_zmenen. Na dnešní označení variant (standard, sezona, vetsi) nereaguje, takže odpovídá nový kód produktu. Kdyby se označení sjednotila s ceníkem, stránka by musela znát i tento kód.
- Mimo zadání, neměníme: když při odesílání objednávky úplně vypadne síť, tlačítko zůstane neaktivní do nového načtení stránky. Tak se to chová už dnes.

## Jak ověřit
CENA, na místní kopii v prohlížeči (změny ceníku necommitovat):
1. Přihlaste se jako správce, otevřete Nastavení → Předplatné, zvolte Větší provozovna na 12 měsíců, vyplňte fakturační údaje a zaškrtněte spotřebitele i žádost o zahájení.
2. Nechte stránku otevřenou a ve web/cenik.json změňte cenu Větší provozovny.
3. Klepněte na „Objednávka zavazující k platbě“. Uvidíte hlášku o změně ceny s novou částkou a stejnou částku v „Celkem k úhradě“. Varianta, délka, údaje i obě zaškrtnutí zůstaly a v historii nic nepřibylo.
4. Klepněte znovu. Objednávka se přijme a v historii má novou částku. Pak ji zrušte.
5. Totéž zkuste v angličtině, hláška je anglicky.
6. Se stálou cenou objednejte Standard na 6 měsíců. Projde napoprvé a částka v historii je stejná jako před odesláním. Účet smí objednat třikrát za 24 hodin, zrušené objednávky se počítají.

ŠIPKA, na telefonu (390 px), tabletu (820 px) a notebooku (1280 px), vždy ve světlém i tmavém režimu:
7. Otevřete Nastavení → Předplatné, detail sady a Přípravu kol. Vlevo v hlavičce je jedna šipka uprostřed tlačítka a klepnutí vrátí o obrazovku zpět.
8. Projděte ostatní obrazovky se šipkou, průvodce Nová sada a návod. Dvojitá šipka nikde není.
9. Tlačítko má 44 × 44 px a čtečka ho přečte jako „Zpět“, v angličtině „Back“.

BEZE ZMĚNY:
10. Ve výpisu změn nejsou web/cenik.json, data-manifest.json, zásady, podmínky, migrace ani styly.

## Akceptační scénáře (CI je spustí proti API)
- Správce účtu B — odešle objednávku se starou cenou — server ji odmítne (409, kód cena_se_zmenila) a ve výpisu objednávek nic nepřibude.
- Správce účtu B — odešle objednávku bez ceny nebo s měsíční cenou u šesti měsíců — server ji odmítne stejně a žádná objednávka nevznikne.
- Správce účtu — odešle objednávku s cenou, která odpovídá ceníku — objednávka se přijme a ve výpisu má svou variantu, délku a stav nová.
- Správce účtu A — s otevřenou objednávkou pošle druhou se správnou cenou — uvidí, že už má rozpracovanou objednávku, a druhá nevznikne.
- Účet B — otevře své objednávky předplatného a zkusí zrušit objednávku účtu A — objednávku účtu A neuvidí ani nezruší.
- Návštěvník — načte aplikaci — tlačítko zpět v hlavičce má popis „Zpět“ a žádnou vlastní kresbu šipky a texty obsahují hlášku o změně ceny česky i anglicky.

## Co se při stavbě upřesnilo
- Persony, fakturační údaje v Předplatném: pod polem se ukazuje počet zapsaných znaků z 600, které server přijme, a pole má 6 řádků místo 4. Zákazník tak pozná, že se vložená adresa vešla celá. Uložení celé adresy ověřuje scénář souhlasu spotřebitele přes export dat.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._