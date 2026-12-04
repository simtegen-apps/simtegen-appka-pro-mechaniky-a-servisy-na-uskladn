# Specifikace — build 23

Do Pneuskladu přibude jedna obrazovka „Převést seznam“. Servis do ní vloží řádky ze staré tabulky (zkopírované buňky z Excelu, CSV nebo volný text). Aplikace je rozdělí do polí sady: zákazník, telefon, SPZ, rozměr, počet kusů, sezóna, značka a dezén, místo a poznámka. Nejdřív vždy deterministickým rozdělením v prohlížeči. Pomocník AI (SimteGen.ai, když si ho servis zapne) dostane jen řádky, kterým rozdělení nerozumělo, a telefony a e-maily jsou v nich zamaskované. Výsledek je návrh se zdrojovým řádkem u každé sady: servis ho opraví, potvrdí a uloží. Celou dávku jde jedním klepnutím vrátit a štítky se hned vytisknou najednou. Nová tabulka, migrace ani přestavba stávajících obrazovek nepřibývá. Je to nový endpoint functions/api/import-sad.js, nový skript web/import.js a funkce import_sad ve web/ai-funkce.json.

## Placená hodnota (proč přijde druhý nákup)
Platí se dál Standard 129 Kč měsíčně za provozovnu: evidence čích kol kde leží, štítky a objednávky s připomínkou. Import je cesta, jak se k té hodnotě dostane servis, který má 100–300 sad v sešitě nebo Excelu a ručně by je nikdy nepřepsal. Po importu má v aplikaci celou loňskou sezónu, v den importu tiskne štítky a před každým přezutím z ní obvolává. Kola tedy fyzicky leží v regálu pod evidencí a předplatné se platí každou sezónu znovu, dokud je skladuje.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová, pryž a výstražné štítky v dílně), kontrast na papíře #f6f4ef asi 4,7:1, tedy ≥ 4,5:1. web/styl.css, web/produkt.css ani DESIGN.md se nemění. Žádná nová barva ani třída: jen .krok/.kroky (už je používá Nová sada), .seznam/.radek, .tabulka-obal/.tabulka, .pole, .volba, .chipy, .hlaska, .kostra, .prazdno, .toast a SimteGen.panel.

TYPY OBRAZOVEK: zákazník nic neskládá ani nekreslí, takže nástroj (výkres) nepřibývá. Všechny obrazovky zůstávají PŘEHLED.

NOVÁ OBRAZOVKA #obrazovka-import „Převést seznam“, typ přehled, dva kroky na jedné obrazovce (stejný vzor jako Nová sada: jedno černé tlačítko v .lista-dole mění text podle kroku). Je jen pro zápis (.jen-zapis: mechanik a správce; jen čtení a servis po konci předplatného ji nevidí). Cesta zpět: šipka v hlavičce (#hlavicka-zpet) vede z kroku 2 na krok 1 a z kroku 1 tam, odkud zákazník přišel (Sklad nebo Dnes). Systémové Zpět dělá totéž. Nic nespoléhá na tlačítka prohlížeče.

Krok 1, „Vložit seznam“ (jedna věc: dostat text dovnitř):
- velké pole textarea „Řádky ze seznamu“ s ukázkou v placeholderu („Dvořák, 205/55 R16, zimní, 4 ks, Nokian, B2“);
- vedlejší tlačítko „Načíst soubor CSV“ (input type=file accept=.csv,.txt; čte se jen v prohlížeči, nikam se nenahrává);
- volba (.volba) „Nejasné řádky rozdělit pomocníkem AI“, vidět jen když je AI zapnutá. Když vypnutá je, správce vidí místo ní odkaz na zapnutí přes modul AI, ostatní nic;
- jedna věta nápovědy: „Zkopírujte buňky z tabulky nebo napište jednu sadu na řádek.“;
- hlavní akce „Rozdělit do polí“.
Stavy kroku 1:
- prázdný: pole prázdné a tlačítko neaktivní, dokud není text;
- načítání: deterministické rozdělení je okamžité. S AI tlačítko aria-busy, pod ním „Rozděluji… 2 / 4“, vedlejší „Zrušit“ a v kroku 2 už .kostra řádků;
- chyba: víc než 500 řádků → hláška u pole „Najednou převedete nejvýš 500 řádků. Rozdělte seznam na části.“ Soubor, který není text/CSV → „Tenhle soubor neumíme přečíst. Uložte tabulku jako CSV nebo zkopírujte buňky.“

Krok 2, „Návrh ke kontrole“ (jedna věta: co se uloží):
- nahoře jeden řádek souhrnu, např. „48 sad · 3 k doplnění · 2 už v evidenci“. Velké číslo tu není, nenese víc než ten řádek;
- u řádků od AI štítek SimteGen.ai.stitek("import_sad", data);
- hromadné volby nad seznamem (jen dvě):
  - chipy „Kde chybí sezóna: Zimní / Letní / Celoroční“ (staré seznamy bývají celé jedné sezóny);
  - volba „Uskladnění je zaplacené“ (zaškrtnutá, jinak by sezónní přehled ukázal všechny převedené sady jako dluh);
- seznam sad. Každý řádek:
  - zaškrtnutí „uložit“;
  - jméno a SPZ;
  - rozměr v Plex Mono (205/55 R16), sezóna, počet kusů, značka;
  - pod tím zdrojový řádek tužkou, aby šlo hned porovnat;
- řádky s problémem jsou nezaškrtnuté a mají hlášku: „Chybí jméno“, „Chybí rozměr“, „Už v evidenci“ (stejný telefon nebo jméno a stejný rozměr u uskladněné sady);
- klepnutí na řádek otevře SimteGen.panel „Upravit sadu“ s poli jako v Nové sadě: jméno, telefon (nepovinný), SPZ, rozměr, kusů, sezóna (chipy), značka a dezén, místo ve skladu, poznámka, a tlačítkem „Hotovo“. Hodnoty se plní jen přes value/textContent;
- ve zkušebním období a nad limitem je nad seznamem hláška „Ve zkušebním období uložíte ještě 12 sad.“ a vedlejší tlačítko „Předplatit“ s atributem data-platba (v aplikaci z Google Play vede jen na nákup přes Google Play, jinak na kartu předplatného);
- hlavní akce „Uložit 48 sad“ (počet zaškrtnutých), vedlejší „Upravit text“ (zpět na krok 1, text zůstane).
Po uložení:
- toast SimteGen.vratitelne(„Uloženo 48 sad“, Vrátit), který celou dávku vrátí;
- krok 2 se změní na výsledek: „Uloženo 48 sad“, hlavní akce „Vytisknout štítky (48)“ (stávající tiskni()), vedlejší „Otevřít sklad“ a „Vrátit převod“.
Stavy kroku 2:
- prázdný: .prazdno „V textu jsme nenašli žádnou sadu.“ + tlačítko „Upravit text“;
- načítání: .kostra řádků během AI a během kontroly duplicit;
- chyba AI (vypnutá, limit, síť, nevalidní výstup): hláška „Pomocník AI teď neodpovídá. Nejasné řádky doplňte ručně.“ Návrh z deterministického rozdělení zůstane, slepá ulička nevznikne;
- chyba uložení: uložené řádky zmizí ze seznamu jako hotové. Neuložené zůstanou s hláškou u řádku (chybí jméno nebo rozměr, limit zkušebního období). Výpadek sítě: „Sady se nepodařilo uložit, zkontrolujte připojení a zkuste to znovu.“ Nic vyplněného nezmizí;
- úspěch: toast a výsledek popsaný výš.

Rozložení:
- telefon: jeden sloupec, .lista-dole s hlavní akcí v dosahu palce, editace v panelu;
- tablet 768–1199: .mrizka, vlevo .s4 vložený text (v kroku 2 jen ke čtení) a souhrn, vpravo .s8 návrh jako .seznam;
- notebook ≥ 1200: totéž, ale návrh v .tabulka-obal/.tabulka se sloupci ✓, Zákazník, Telefon, SPZ, Rozměr, Ks, Sezóna, Značka, Místo, Zdroj. Klepnutí na řádek otevře stejný panel (žádná inline editace buněk).

ZMĚNY STÁVAJÍCÍCH OBRAZOVEK (jen vstup, nic jiného):
- Sklad: v .lista-dole přibude vedlejší „Převést seznam“ (.jen-zapis) vedle hlavní „Nová sada“. Vedlejší „Tisk štítků (N)“ zůstává, takže jsou nejvýš dvě vedlejší.
- Dnes, prázdný stav nového účtu: pod větou „Zapište první uskladněnou sadu.“ přibude vedlejší „Převést starý seznam“ (.jen-zapis) vedle „Naplnit ukázkovými daty“. Hlavní akce „Nová sada na uskladnění“ zůstává. Kdo přechází ze sešitu, má svou cestu na jedno klepnutí.
- Ostatní obrazovky (Načítání, Úvod a přihlášení, Dnes, Sklad, Zákazníci, Zákazník, Nová sada, Sada, Objednávky, Nová objednávka, Příprava kol, Sezónní přehled, Nastavení, Tým, Účet a data, Předplatné) se nemění: typ, hlavní akce i stavy podle SPEC buildu 18. Volání POST /api/navsteva {stranka:"uvod"}, data-ukazka, data-ukazkova-data, data-objednavka a data-predplatne-play zůstávají.

NAVIGACE: beze změny 4 položky (Dnes · Sklad · Objednávky · Nastavení). Import je ze Skladu na 1 klepnutí a štítky z návrhu na 3 klepnutí (Sklad → Převést seznam → Rozdělit → Uložit a pak Vytisknout v téže obrazovce). Spodní pás na telefonu je až po přihlášení, na tabletu a notebooku levý pruh.

TEXTY: každý nový text česky v HTML s data-t a v obou jazycích ve web/texty.js (např. import.nadpis „Převést seznam“ / „Import a list“, import.rozdelit „Rozdělit do polí“ / „Split into fields“, import.ulozit „Uložit {n} sad“ s tvary přes pocet). Chyby API mají kod (import.chybi_jmeno, import.chybi_rozmer, import.limit, import.moc_radku, import.prazdne) se záznamem v HLASKY_SERVERU a chyba.* v texty.js. Vysvětlující text do 20 slov na větu a 50 na obrazovku.

## Plán
1. Před stavbou si přečíst AI.md (obnoví ho stavba spolu s web/ai.js, functions/api/ai/* a ai-stav.js; v repu teď chybí) a držet se jeho tvaru SimteGen.ai, ai-funkce.json a zapínání. Kde se tahle specifikace s AI.md rozchází, platí AI.md a odchylka se zapíše do SPEC.md.
2. web/ai-funkce.json (nový), funkce „import_sad“:
   - účel (do 300 znaků): „Rozdělí řádky starého seznamu uskladněných pneu do polí sady (zákazník, telefon, SPZ, rozměr, počet kusů, sezóna, značka, místo, poznámka). Nic nevymýšlí, chybějící pole nechá prázdné.“
   - schéma výstupu: {radky:[{radek:int, jmeno:str, telefon:str, spz:str, rozmer:str, pocet_kusu:int|null, typ:"zimni"|"letni"|"celorocni"|"", znacka:str, pozice:str, poznamka:str}]}
   - hodnocení, ≥ 4 vymyšlené případy:
     a) volný text „12: Dvořák Petr, 6AB 1234, 205/55 R16 zimní Nokian WR 4ks regál B2 ⟨T1⟩“ → rozmer „205/55 R16“, typ zimni, pocet 4, pozice „B2“, telefon „⟨T1⟩“;
     b) tabulka s hlavičkou „Zákazník⇥Rozměr⇥Ks⇥Pozn.“ a řádkem „Kučerová⇥195/65r15⇥2⇥jen přední“ → rozmer „195/65 R15“, pocet 2, typ „“;
     c) anglicky „Smith J. – 225/45R17 summer x4 Michelin Primacy, rack C1“ → letni, znacka „Michelin Primacy“, pozice „C1“;
     d) „Horák – zimní kola, ještě nedodal“ → rozmer „“ (nevymýšlet), typ zimni, poznamka „ještě nedodal“.
3. web/import.js (nový, klasický skript s defer, sdílí globální rozsah s pneusklad.js: api, ukaz, tiskni, $):
   a) rozdelBezAI(text): řádky; oddělovač tab > ; > , > dvě a více mezer > volný text; rozpoznání hlavičky (jméno/zákazník/name, tel/phone, SPZ/RZ/plate, rozměr/size, ks/počet/qty, sezóna/typ/season, značka/výrobce/brand/dezén, místo/regál/pozice/rack, pozn/note, kód/číslo → do poznámky „Původní štítek …“). Bez hlavičky regulární výrazy:
      - rozměr \d{3}/\d{2} Z?R \d{2}(,5)? normalizovaný na „205/55 R16“;
      - telefon (+420)? 9 číslic;
      - SPZ ČR;
      - „4 ks / x4 / pcs“;
      - sezóna (zim/winter/M+S/3PMSF → zimni, let/summer → letni, celo/all season/4S → celorocni);
      - slovník běžných výrobců pneu pro značku, místo po slovech regál/místo/pozice/rack;
      - jméno = úvodní text, poznámka = zbytek.
      Řádek je rozdělený, když má jméno i rozměr.
   b) rozdelAI(nerozdelene): jen když je AI zapnutá a volba zaškrtnutá. Telefony a e-maily se nahradí tokeny ⟨T1⟩/⟨E1⟩ a mapa zůstane v paměti. Posílá se hlavička (je-li) a nejvýš 40 očíslovaných řádků na jedno volání SimteGen.ai, nejvýš 300 řádků na import. Výstup se validuje deterministicky:
      - radek musí být mezi odeslanými;
      - typ jen z výčtu, jinak „“;
      - rozměr musí projít regexem, jinak „“;
      - počet 1–8, jinak null;
      - řetězce se zkrátí na limity serveru;
      - tokeny se vrátí jen ty, které existovaly.
      Při chybě nebo vypnuté AI zůstane výsledek bez AI a ukáže se hláška.
   c) Návrh: vykreslení seznamu nebo tabulky jen přes textContent/value, štítek SimteGen.ai.stitek u řádků od AI, panel úprav (SimteGen.panel), hromadná sezóna, „zaplaceno“, zaškrtnutí.
   d) POST /api/import-sad {akce:"zkontrolovat"} pro duplicity a limit, pak {akce:"ulozit"} po dávkách 50. Po uložení SimteGen.vratitelne s {akce:"vratit"}, výsledek a tiskni(uložené sady).
4. functions/api/import-sad.js (nový, POST). Pořadí kontrol jako v sady.js: data.uzivatel → vyzadujPredplatne → smiPsat. Vždy WHERE uzivatel_id = data.servis.id.
   - akce "zkontrolovat" (jen čte): ke každému řádku vrátí zakaznik_id existujícího zákazníka (shoda číslic telefonu, jinak jediná shoda jména bez diakritiky) a duplicita=true, když ten zákazník má uskladněnou sadu se stejným rozměrem. Dál zbývající limit zkušebního období (limit_sad − uskladněné; null u placeného).
   - akce "ulozit" (nejvýš 50 řádků, jinak 422 import.moc_radku):
     - po řádcích: ocisti na limity sady; jméno povinné (import.chybi_jmeno) a rozměr povinný (import.chybi_rozmer);
     - telefon při importu nepovinný (odchylka k potvrzení);
     - zákazník: shodný, nebo nový (zákazník opakovaný v dávce jen jednou);
     - zkontrolujLimit před každou sadou, při limitu stav "limit" a kod import.limit;
     - sada se zapíše INSERTem se stejnými sloupci jako sady.js: novyKodSady, typ z TYPY_PNEU (prázdný → zimni jen když ho klient neposlal, klient posílá vždy vyplněný), pocet 1–8 (výchozí 4), dezen ← značka, pozice, poznamka, zaplaceno 0/1, cena_skladovani = nastavení vychozi_cena, ukazka 0;
     - pohyb "prijem" s poznámkou „import“.
     Vrací {radky:[{radek, stav:"ulozeno"|"chyba"|"limit", kod?, chyba?, sada?}], nove_zakaznici:[id]}.
   - akce "vratit" {sady:[id], zakaznici:[id]}: smaže jen sady vlastního účtu ve stavu uskladneno, vytvořené před méně než 24 h a bez objednávky. Zákazníky smaže jen ty vytvořené před méně než 24 h a bez jediné sady. Vrací počty. sady.js, zakaznici.js ani spolecne.js se nemění (helpery se jen importují).
5. web/index.html:
   - nová sekce #obrazovka-import (krok 1, krok 2, výsledek, panel úprav, .lista-dole s jedním .tlacitko);
   - vedlejší tlačítka ve Skladu (#sklad-import) a v prázdném stavu Dnes (#dnes-import);
   - &lt;script src="import.js" defer&gt; za pneusklad.js;
   - zapisNavstevu, start, data-ukazka, data-ukazkova-data, data-objednavka, data-predplatne-play a patička beze změny.
6. web/pneusklad.js, minimálně:
   - obrazovka-import v ukaz/otevriZvenku, titulek a cíl šipky Zpět;
   - obsluha #sklad-import a #dnes-import;
   - řádky HLASKY_SERVERU pro nové hlášky.
7. web/texty.js: všechny nové klíče cs i en se stejnými {proměnnými} a tvary množného čísla.
8. data-manifest.json:
   - do aplikace.dlouhy_popis (cs i en) jedna pravdivá věta: „Starý seznam sad převedete z tabulky najednou: aplikace ho rozdělí do polí, nejasné řádky na přání pomocník AI, a vy návrh před uložením zkontrolujete.“;
   - ukladame, migrace, cookies ani služby produkt nemění. Položky modulu AI (ai_ucty …, AWS/Mistral) doplní stavba modulem, ne stavitel;
   - snímky beze změny (je jich už 6).
9. napoveda.json: téma „Převod starého seznamu“ cs i en (CSV, kopírování buněk, AI jen na nejasné řádky, telefony se do AI neposílají, vrácení převodu).
10. uat/scenare.json: scénáře z pole akceptace, včetně GET /import.js a GET /ai-funkce.json.
11. play/co_je_noveho.txt: „Starý seznam uskladněných pneu převedete do skladu najednou. Vložte řádky z tabulky nebo soubor CSV a aplikace je rozdělí na zákazníka, rozměr, počet kusů, sezónu, značku a poznámku. Nejasné řádky může na vaše přání rozdělit pomocník AI. Vše nejdřív uvidíte jako návrh, opravíte a teprve pak uložíte a vytisknete štítky.“
12. SPEC.md vloží firma (schválená specifikace). Stavitel nastaví číslo aktuálního buildu v nadpisu a v README: poslední commity nesou build 20, SPEC.md ještě build 18, takže se sjednotí na aktuální. Pak připíše odchylky:
    - telefon nepovinný při importu;
    - zaplaceno jako hromadná volba;
    - starý kód štítku do poznámky.
    README dostane sekci „Převod seznamu (build N)“.
13. Generátory a kontroly pustí člověk (Python ani node tu neběží), v tomto pořadí:
    - python vykresli_napovedu.py, vykresli_zasady.py, vykresli_seo.py, vykresli_aplikaci.py;
    - kontrola_manifestu.py (node --check import.js), kontrola_jazyku.py, uat_kontrola.py, bezpecnostni_kontrola.py (AI jen přes bránu) a vizualni_kontrola.py --prihlasit.

## Soubory
- web/index.html
- web/import.js (nový)
- web/pneusklad.js
- web/texty.js
- web/ai-funkce.json (nový)
- functions/api/import-sad.js (nový)
- data-manifest.json (jen aplikace.dlouhy_popis cs/en)
- napoveda.json (+ přegenerovaný web/napoveda.html)
- uat/scenare.json
- play/co_je_noveho.txt
- SPEC.md
- README.md
- generované, pustí člověk: web/zasady.html, web/podminky.html, web/zpracovatelska-smlouva.html, web/privacy.html, ZAZNAM_O_ZPRACOVANI.md, play/zaznam.json, play/BEZPECNOST_DAT.md
- needitovat (přinese obnova šablony/modulu AI): AI.md, web/ai.js, ai.js, functions/api/ai/*, functions/api/ai-stav.js, web/simtegen.js, web/play.js

## Rizika
- AI.md v repu teď není. Tvar SimteGen.ai, ai-funkce.json, zapínání a limity modulu jsou odvozené ze zadání. Stavitel je po obnově modulu ověří a podle AI.md upraví.
- Osobní údaje v AI: jména motoristů a SPZ do pomocníka AI jdou (zpracování v EU, text se neukládá, zásady to s modulem pokrývají). Telefony a e-maily se maskují a AI dostane jen řádky, kterým nerozumělo deterministické rozdělení. AI si zapíná zákazník sám. Testovací a hodnoticí data jsou vymyšlená, produkční data se k ladění nepoužijí.
- Odchylka k potvrzení majitelem: při importu je telefon nepovinný (staré seznamy ho často nemají). Takový zákazník nejde obvolat ze sezónního přehledu a při ruční úpravě ho aplikace o telefon požádá (stávající pravidlo zakaznici.js zůstává).
- „Uskladnění je zaplacené“ je hromadně zaškrtnuté. Kdo ho nechá omylem, nebude mít v přehledu dlužníky. Volba je proto viditelná nad seznamem a jde změnit u každé sady.
- Zkušební období má limit 40 uskladněných sad. Velký seznam se celý uloží až po zaplacení. Je to záměrná cesta k platbě (data-platba), ale zákazník to nesmí vidět jako chybu: proto hláška ještě před uložením.
- Kódy sad vznikají nové (26-0001…). Původní štítky na kolech je potřeba přetisknout. Původní kód, pokud je v seznamu, jde do poznámky.
- Deterministické rozdělení volného textu bude u neuspořádaných seznamů slabé. Proto existuje AI, panel úprav a zdrojový řádek u každé sady. Kontrola duplicit je heuristická (telefon nebo jméno a rozměr), takže je jen nabídka, ne zákaz.
- Náklad AI: strop 300 řádků a 40 řádků na volání. Limity kreditu hlídá brána modulu.
- Výkon: 500 řádků v prohlížeči je okamžitých. Server ukládá po 50, ~5 dotazů D1 na řádek.
- Vrácení funguje jen 24 h a jen u sad bez objednávky. Po delší době se maže ručně jako dosud.
- Generátory ani kontroly tu nejdou spustit, před CI je musí pustit člověk.

## Jak ověřit
1. Telefon (aplikace z Google Play nebo web), účet správce se zapnutým pomocníkem AI:
   - Sklad → „Převést seznam“, vložit 10 řádků zkopírovaných z vymyšlené tabulky v Excelu (s hlavičkou) → „Rozdělit do polí“;
   - musí přijít návrh s 10 sadami, rozměr ve tvaru 205/55 R16 a u každé zdrojový řádek.
2. Do textu přidat 3 neuspořádané řádky volným textem a zopakovat. U nich je štítek pomocníka AI, telefon je zpět v čitelné podobě a v síťové záložce (DevTools) požadavek na /api/ai/navrh obsahuje ⟨T1⟩ místo čísla.
3. Řádek bez rozměru je nezaškrtnutý s hláškou „Chybí rozměr“. Klepnutí otevře panel, doplnit rozměr → „Hotovo“ → řádek se zaškrtne.
4. Chipy „Kde chybí sezóna: Letní“ doplní sezónu jen tam, kde chyběla.
5. „Uložit 13 sad“ → toast s „Vrátit“ a výsledek s „Vytisknout štítky (13)“ → otevře se tisk 13 štítků. Ve Skladu je 13 nových sad, v Zákaznících noví zákazníci a opakovaný zákazník jen jednou.
6. Totéž vložit znovu → u všech řádků „Už v evidenci“, nezaškrtnuté.
7. „Vrátit převod“ → sady i nově založení zákazníci zmizí.
8. Vypnout pomocníka AI (nebo v DevTools zablokovat /api/ai/*) → volba AI zmizí nebo se ukáže hláška a návrh z deterministického rozdělení zůstane použitelný.
9. Nový zkušební účet: v prázdném stavu Dnes je „Převést starý seznam“. Vložit 60 řádků → hláška „Ve zkušebním období uložíte ještě 40 sad.“ s „Předplatit“ (v aplikaci vede na Google Play).
10. Účet s rolí jen čtení tlačítko „Převést seznam“ nevidí.
11. Tablet a notebook: návrh vpravo (.s8, na notebooku tabulka), text vlevo, nic nepřetéká. ?jazyk=en: všechny texty importu anglicky.
12. Regrese: Nová sada, tisk štítku, objednávka, Připravit kola a /api/navsteva na úvodu fungují jako v buildu 18.
13. CI zelené: kontrola manifestu, jazyků, UAT, bezpečnostní (AI jen přes bránu) a vizuální kontrola.

## Akceptační scénáře (CI je spustí proti API)
- Účet A pošle POST /api/import-sad {akce:"ulozit"} se třemi řádky (dva pro stejného zákazníka s telefonem, třetí bez telefonu) a musí dostat 200 se třemi stavy "ulozeno" a kódy sad. GET /api/sady pak ukáže ty sady s rozměrem, počtem kusů, sezónou a značkou v dezénu a GET /api/zakaznici dva nové zákazníky, ne tři.
- Účet A pošle POST /api/import-sad {akce:"ulozit"} s řádkem bez jména a řádkem bez rozměru vedle platného řádku a musí vidět u vadných stav "chyba" s kod import.chybi_jmeno a import.chybi_rozmer, zatímco platný řádek je "ulozeno".
- Účet A pošle POST /api/import-sad {akce:"zkontrolovat"} se stejnými řádky znovu a musí vidět duplicita true se zakaznik_id svého zákazníka, přičemž počet sad v GET /api/sady se nezmění.
- Účet A pošle POST /api/import-sad {akce:"vratit"} s id sad a zákazníků z uložení a musí dostat 200; GET /api/sady?stav=vse ty sady už neobsahuje a GET /api/zakaznici nově založené zákazníky taky ne.
- Účet B pošle POST /api/import-sad {akce:"vratit"} s id sad účtu A a {akce:"zkontrolovat"} se jmény zákazníků účtu A a musí vidět 0 vrácených, žádnou duplicitu ani zakaznik_id účtu A; účet B v GET /api/sady nevidí žádnou sadu účtu A a účet A je dál vidí všechny.
- Nepřihlášený návštěvník otevře GET /import.js a GET /ai-funkce.json a musí dostat 200, skript obsahuje rozdelBezAI a SimteGen.ai a soubor funkcí obsahuje import_sad s aspoň třemi případy v hodnoceni.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._

## Co se při stavbě oproti specifikaci změnilo

Prosíme majitele o potvrzení bodů 1–4 a 4a–4d. Ostatní jsou upřesnění, která vynutila šablona nebo modul AI.

4c. **Nová sada jde zapsat i bez známého majitele** (persony, mimo převod; spec říkala, že `sady.js` se nemění). Úkol „Zapíšu novou sadu pro auto 5AB 1187“ dřív končil na „Vyberte zákazníka nebo zapište jméno“, protože majitele kol mechanik u pultu často nezná.
   - **Teď:** krok „Čí jsou kola“ jde přeskočit a sada se zapíše pod SPZ (nebo vozidlo). Vede k tomu věta „Majitele neznáte? Pokračujte, sadu zapíšeme pod SPZ.“
   - **Telefon** je při zápisu nové sady nepovinný, stejně jako u převodu (bod 1). `functions/api/sady.js` ho už nevyžaduje.
   - **Beze změny:** v kartotéce zůstává telefon pro úpravu zákazníka povinný (`zakaznici.js`). Zákazník bez telefonu se neobjeví v obvolávání, dokud ho někdo nedoplní.
4d. **Vstup do převodu ve Skladu je odkaz „Převést seznam →“ v nadpisu**, ne vedlejší tlačítko v dolní liště (spec). Na počítači je dolní lišta až pod celým seznamem sad a persona převod nenašla. Odkaz v nadpisu je vidět na všech zařízeních bez posouvání. Z prázdného stavu Dnes vede dál tlačítko „Převést starý seznam“.

4a. **Tlačítko „Předplatit“ v převodu je bez `data-platba`** (spec ho chtěla).
   - Šablona (`otevriPlatbu` v `simtegen.js`) bere první `[data-platba]` na stránce. Kvůli skrytému tlačítku v převodu by přestala používat produktový pruh předplatného.
   - Tlačítko otevírá obrazovku Předplatné přímo (`otevriPredplatne`). V aplikaci z Google Play je na ní jen nákup přes Google Play (`[data-predplatne-play]`) a fakturační objednávku (`[data-objednavka]`) šablona skryje. Na webu vede na fakturační objednávku jako dosud.
4b. **Snímky v obchodě (`aplikace.snimky`) se mění**, spec říkala „beze změny“. Recenze potřebuje snímky převodu s daty a kontrola fotí klepnutím z manifestu jen první čtyři snímky s `kliky`. Je jich nejvýš šest.
   - **Nové pořadí:** Dnes · Sklad · Detail sady · Převést seznam (návrh, i na tabletu) · Štítky po převodu (výsledek) · Připravit kola. Detail sady je před výsledkem, protože snímek výsledku uloží do ukázkového účtu devět sad bez hloubek dezénu a Detail by pak otevřel jednu z nich.
   - **Ze záznamu v obchodě vypadly Objednávky a Sezóna.** Obě obrazovky v aplikaci zůstávají a kontrola je dál fotí jako každou obrazovku. Sklad už nepotřebuje `kliky`, protože `window.ukaz` ho teď načte sám (bod 13).
   - **Snímky převodu** otevřou převod a klepnou na nové vedlejší tlačítko „Vyzkoušet na ukázce“. To vloží vymyšlený seznam (tabulka s hlavičkou, řádek volným textem a řádek bez rozměru) a rozdělí ho. Snímek výsledku navíc klepne na Uložit.
   - **Štítek pomocníka AI** na snímku není: ukázkový účet má pomocníka vypnutého (zapíná ho správce) a ukázkový režim modulu vrací jen zástupná data.

1. **Telefon je při převodu nepovinný** (odchylka už z rizik spec). Staré seznamy ho často nemají.
   - Zákazník bez telefonu nejde obvolat ze sezónního přehledu.
   - Při ruční úpravě zákazníka ho aplikace o telefon požádá jako dosud (`zakaznici.js` se nemění).
2. **„Uskladnění je zaplacené“** je hromadná volba nad návrhem, zaškrtnutá. Jde změnit i u jednotlivé sady v panelu Upravit sadu. Server bere hodnotu sady, jinak hromadnou.
3. **Původní kód štítku** (sloupec Kód, Číslo, Štítek, ID) jde do poznámky jako „Původní štítek …“. Sada dostane nový kód a štítek se tiskne znovu.
4. **Pomocníka AI zapíná a používá jen správce účtu, tedy majitel provozovny** (po recenzích, vynucuje to server).
   - Aplikace přepínač dosud neměla a modul AI ho vyžaduje (AI.md bod 7). Je to řádek „Zapnout pomocníka AI“ v Účtu a datech s jednou větou, co se posílá a kam.
   - Přepínač, volbu AI i odkaz „Zapnout pomocníka AI v Účtu a datech“ vidí jen majitel účtu (`.jen-vlastnik`). Souhlasí to se zpracovatelskou smlouvou („Zapne-li ho správce (administrátor účtu)“).
   - **Server:** produktový `functions/_middleware.js` odmítne `POST /api/ai/nastaveni` i `POST /api/ai/navrh` od každého, kdo není majitel provozovny (`data.servis.vlastni`), s kódem `vypnuto` (403). Platí to i pro pozvaného správce. Zároveň jim nastaví `context.data.ai_smi = false` (AI.md bod 5), takže modul odpoví kódem `role` i ve stavu pomocníka.
   - **Kredit za provozovnu:** modul počítá kredit k osobě. Protože AI smí jen majitel, platí limit z podmínek (200 akcí měsíčně, 20 ve zkušebním období) za provozovnu, ne za každého člena týmu.
   - **Mechanik a kolegové** převádějí bez AI (deterministické rozdělení a panel úprav mají celé). Chce-li majitel AI i pro tým, je to změna modulu (zapnutí a kredit za provozovnu) a textu smlouvy, ne stavby.
5. **Kódy chyb bez tečky:** `import_chybi_jmeno`, `import_chybi_rozmer`, `import_limit`, `import_moc_radku`, `import_prazdne`.
   - `SimteGen.chyba` přijímá jen kód z `[a-z0-9_]`, kód s tečkou by nikdy nepřeložil.
   - Slova jsou ve slovníku jako `chyba.import_*`. Akceptační scénář proto hledá `import_chybi_jmeno`, ne `import.chybi_jmeno`.
6. **Tvar funkce AI podle AI.md:**
   - výstup je `{"polozky": [...]}` (schéma `pole` + `seznam: 40`), ne `radky`;
   - `typ` je výběr ze tří hodnot a chybějící sezónu model vynechá (prázdná hodnota výběru ve schématu brány není);
   - přibyly `nazev` / `nazev_en` a pátý případ v `hodnoceni` (dva řádky naráz, celoročky, telefon jako značka ⟨T2⟩).
   - Když návrh selže, ukáže se věta modulu (`zprava`, AI.md bod 5) a za ní „Nejasné řádky doplňte ručně“.
7. **Sezóna se nehádá** (po recenzi). Chipy „Kde chybí sezóna“ nejsou předvolené. Řádek, kterému sezónu nedal seznam ani AI, má hlášku „Chybí sezóna“, počítá se do „k doplnění“ a zaškrtnout jde až po volbě chipu nebo sezóny v panelu. Volba chipu takové řádky doplní a zaškrtne. Stejně se nedají zaškrtnout řádky bez jména nebo rozměru. „Už v evidenci“ zákazník zaškrtnout smí, je to nabídka, ne zákaz.
8. **Vrácení převodu:**
   - vrácené sady se vrátí do návrhu, zaškrtnuté, takže jde opravit a uložit znovu;
   - server k tomu vrací i `vracene_sady` (čísla sad, které opravdu zmizely). Sada mezitím objednaná zůstává ve skladu a aplikace to řekne.
9. **Částečné uložení** (limit zkušebního období, vadný řádek): karta „Uloženo N sad“ ukáže vedlejší „Vytisknout štítky (N)“ a „Vrátit převod“. Neuložené řádky zůstanou pod ní s hláškou a hlavní tlačítko je dál „Uložit …“. „Upravit text“ se v tu chvíli schová, aby se uložené sady nepřevedly podruhé.
10. **Panel Upravit sadu** leží mimo obrazovku (jako návod) a má černé „Hotovo“. Panely vizuální kontrola mezi hlavní tlačítka obrazovky nepočítá.
11. **Načítání skriptů:** `ai.js` (modul) se načítá za `texty.js`, dosud chyběl. `import.js` má `defer`.
12. **Nápověda** má nové téma „Převod starého seznamu“ (česky i anglicky). Témat je teď 12. Limit 3–8 překročila nápověda už dřív, žádné téma se nemazalo.
13. **Oprava po recenzi: start s hláškou „Maximum call stack size exceeded“ a obrazovky otevřené zvenku bez dat.**
    - **Příčina (druhé kolo recenze):**
      - V `pneusklad.js` byla vnitřní funkce deklarovaná jako `function ukaz` na nejvyšší úrovni klasického skriptu. Taková deklarace je vlastnost `window.ukaz`.
      - Řádek `window.ukaz = otevriZvenku` (od buildu 18) proto přepsal i samotné `ukaz`. `otevriZvenku` začíná voláním `ukaz(id)`, takže volalo samo sebe donekonečna.
      - Start spadl na `ukaz("obrazovka-dnes")`. Kontrola se snímky volá `window.ukaz` a po výjimce přepne obrazovky sama: proto Sklad, Zákazníci, Objednávky i Příprava bez dat a menu na Dnes. Stejný obraz recenze viděla už v buildu 18.
      - Pojistka z prvního kola (`otevriZvenkuBezi`) to nezastavila, protože vnořené `ukaz` byla zase ta samá funkce.
    - **Oprava:** vnitřní přepínání se jmenuje `prepniObrazovku` a `ukaz` je `const`. Globální lexikální jméno sdílí `prihlaseni.js` i start v `index.html`, ale přiřazení do `window.ukaz` (vstup pro šablonu a kontrolu) ho už nepřepíše. Menu se zvýrazní, protože se `ukaz` opravdu provede.
    - **Pojistky z prvního kola zůstávají:**
      - `window.ukaz` (`otevriZvenku`) běží jen jednou naráz. Vnořené volání jen přepne obrazovku a nic dalšího nespustí.
      - `nactiHlavni` volá obsluhy z `import.js` (`importObnov`, `nactiAiUctu`) až v další úloze (`setTimeout`), nikdy uvnitř volání. Mezi soubory tak nevznikne synchronní kruh a chyba v `import.js` nezastaví start ani menu.
      - V `import.js` mají vykreslení obrazovky a `importObnov` pojistku proti vnoření. Obsluha systémového Zpět překresluje až v další úloze.
      - `poPrihlaseni` volá `obnovAktivni` i přepnutí na Dnes přes `zkus()`. Chyba se ohlásí počítadlu se souborem a řádkem, ale Dnes se vždy načte (ukázková data, „—“ už ne).
      - Tlačítko „Předplatit“ v převodu už nemá `data-platba` (viz bod 4a).
    - **Hláška startu** ukazuje zákazníkovi jen „Aplikaci se nepodařilo spustit. Zkuste to prosím znovu.“ Podrobnosti (soubor, řádek, text chyby) jdou do konzole a do počítadla chyb.
    - **Ověření:** `python vizualni_kontrola.py --prihlasit --snimky DIR` (stavitel prohlížeč spustit nemůže, snímky pořídí tento běh).
      - Žádná obrazovka nesmí mít hlášku startu.
      - Dnes, Sklad, Zákazníci, Objednávky, Připravit kola a Detail sady musí ukázat data z `play/ukazka.json` a menu má zvýrazněnou otevřenou obrazovku.
      - **Převod, krok 1:** snímek obrazovky převodu na všech šířkách.
      - **Převod, krok 2** (snímek z manifestu „Převést seznam“, telefon a tablet: text vlevo `.s4`, návrh vpravo `.s8`): deset sad ze zdrojových řádků, jedna „Chybí rozměr“.
      - **Výsledek** (snímek „Štítky po převodu“): „Uloženo 9 sad“, „Vytisknout štítky (9)“ a „Vrátit převod“.
      - **Zbývá ručně:** tabulka návrhu na notebooku (≥ 1200 px) a panel Upravit sadu. Kontrola je klepnutím z manifestu fotí jen na telefonu a tabletu. Ručně: na notebooku Převést seznam → Vyzkoušet na ukázce a klepnout na řádek.
      - Kdyby hláška startu zůstala, konzole z běhu říká přesné místo (`Pneusklad: start — …`).
14. **Soubory modulu a šablony, ne práce stavitele:** položky `ai_ucty`, `ai_kredity`, `ai_pouziti` a služby Amazon Web Services a Mistral AI v `data-manifest.json`, `db/migrace/0990_ai.sql`, `ai.js`, `AI.md`, `web/ai.js`, `functions/api/ai/*`, `functions/api/ai-stav.js` a text o pomocníkovi AI v generátoru zásad přinesla obnova modulu AI. V PR je prosím uveďte jako obnovu modulu. Stavitel v manifestu změnil jen `aplikace.dlouhy_popis` a znění účelu `ai_kredity` (obojí cs i en, viz bod 15).
15. **Bezpečnostní recenze: souběh a oprávnění.** Soubory modulu AI (`ai.js`, `functions/api/ai/*`) a šablonový `functions/api/_middleware.js` se v produktu neupravují, stavba je obnoví. Pojistky proto stojí v produktovém `functions/_middleware.js`, který běží před nimi a obnovu šablony přežije, stejně jako tam už stojí brána veřejných zápisů.
    - **Kredit AI vede jen modul** (oprava po kontrole manifestu, build 23):
      - Produktový middleware dřív kredit rezervoval sám ve vlastních řádcích `ai_kredity`. Kontrola to odmítla: tabulky modulu (`ai_ucty`, `ai_kredity`, `ai_pouziti`) zapisuje jen `ai.js` a vlastní počítání kreditu, období ani ochranné lhůty produkt mít nesmí (AI.md bod 5). Rezervace, výpočet nároku i úklid se z `functions/_middleware.js` odstranily, produkt už tabulky modulu jen čte.
      - Obnovený modul sám rezervuje kredit atomicky před voláním brány (`… DO UPDATE … WHERE pocet < limit RETURNING`), vrací ho při neúspěchu a v ochranné lhůtě šablony (`ochranna_lhuta`) přizná nejvýš zbytek kreditu zkušebního období. Tyhle dvě díry z recenze tak drží modul.
      - **Připomínka k modulu, k potvrzení majitelem (výhrada „kredit se rezervuje podle data, ne podle předplatného“):** modul počítá zaplacený kredit po kalendářních měsících (`obdobi` = `RRRR-MM`). Servis, který platí od 20., tak dostane nový kredit už 1., tedy dvakrát za jednu platbu. Produkt to opravit nesmí (AI.md bod 5, CI), oprava patří do `ai.js`: období zaplaceného kreditu počítat od `plati_do` (každý zaplacený měsíc 200 návrhů, nové `plati_do` = nový kredit). Do té opravy výhrada majitele platí jen v modulu, ne v produktu.
      - V `data-manifest.json` se účel `ai_kredity` (česky i anglicky) vrátil k tomu, co tabulka skutečně drží (počet použitých návrhů za měsíc, jednorázově ve zkušební době), proto se musí přegenerovat zásady (`python vykresli_zasady.py`).
      - Navíc platí limit tempa: 12 návrhů za minutu na účet (atomické `vLimitu`).
    - **Hlášení návrhu AI** (`/api/ai/nahlasit`):
      - stejné atomické limity jako `/api/hlaseni`: 5 za hodinu na účet a 30 za hodinu a 200 za den za produkt, plus společná brzda hlášení šablony;
      - funguje jen se zapnutým pomocníkem (jinak 409, kód `vypnuto`, ověřuje to akceptační scénář);
      - ukázkové účty mají jen malý společný strop 20 za hodinu, jako v šabloně. Zrcadlení do GitHubu je v souboru modulu a z produktu ho vypnout nejde, zbytková díra je tedy ohraničená tím stropem. Úplné vypnutí zrcadlení pro ukázkové účty patří do modulu AI.
    - **Relay `/api/ai-stav`** (soubor modulu, veřejný bez přihlášení, přeposílá tělo na interní AI bránu): dřív bez limitu. Produktový middleware ho teď brzdí atomickými limity v D1 (`vLimitu`, ne počítadlem v paměti):
      - **každý požadavek**, i nepodepsaný, se počítá jen podle adresy (IPv6 po /48): nejvýš 6 za hodinu a 30 za den (atomické `vLimitu`). Útočník vyčerpá jen svou adresu, ne adresu mini PC;
      - **strop celého produktu** (12 za hodinu, 60 za den; mini PC potřebuje 24 denně) počítá jen příkazy, které brána přijala (odpověď 2xx). Nepodepsaný nebo podvržený požadavek se do sdíleného počítadla nezapíše, takže nikdo z mnoha adres hodinový příkaz mini PC nezastaví (oprava po recenzi: dřív se do stropu počítal každý požadavek kohokoli). Strop drží pro případ uniklého podpisového klíče. Počítadlo přijatých příkazů leží ve vlastních řádcích tabulky `limity` (klíč „vse“, bez osobních údajů) a staré uklidí šablona;
      - tělo nad 60 kB se odmítne už podle hlavičky `Content-Length`.

      Podpis příkazu se tu neověřuje: jeho formát zná jen brána a modul a nápodoba by mohla zastavit hodinový příkaz. Ověření podpisu a času už v relay patří do modulu AI (jako v `souhrn.js`).
    - **Oprávnění:** viz bod 4. Zapnout, potvrdit upozornění a žádat o návrh smí jen majitel provozovny.
    - **Limit zkušebního období při převodu** (`import-sad.js`) se vynucuje uvnitř zápisu. Ve zkušebním období se sada zapisuje podmíněným `INSERT … SELECT … WHERE (počet uskladněných) < limit`. Když souběžný převod limit mezitím zaplnil, řádek dostane stav `limit` a zákazník založený kvůli němu se zase smaže.
    - **Doporučení pro modul a šablonu (mimo tuto stavbu):** období kreditu podle předplatného (viz výš) a limity hlášení patří přímo do `ai.js` a šablonového middlewaru, aby je měly všechny produkty. Limity hlášení a tempa do té doby drží produktový middleware, kredit jen modul.
16. **Kontrast „0“ v týdenním pásu Objednávek** (starší vada, recenze): `styl.css` (šablona, neupravuje se) kreslí počet u dne bez objednávek barvou linky (1,7:1). `<style>` v `index.html` ho přebarví proměnnou `--barva-tuzka`. Text smí jen inkoust a tužka (DESIGN.md) a tužka splňuje kontrast 4,5:1 hlídaný v CI. Přímo zapsaná barva v HTML není.
17. **Persony (zákaznické úkoly):**
    - **Ukázka převodu** má deset vymyšlených řádků. Poslední má rozměr zapsaný bez „R“ („195/65 15“), takže je „k doplnění“ a správný rozměr se opíše ze zdrojového řádku v panelu Upravit sadu. Jde tak dokončit celý úkol: rozdělit, doplnit rozměr a uložit všechny najednou.
    - **Po tisku štítků** se ukáže věta „Otevřeli jsme tisk štítků (N). Vyberte tiskárnu štítků.“ Dřív po tisku nic nepotvrdilo, že se stal.
    - **U „Vrátit převod“** stojí věta, že vrácené sady zůstanou v návrhu a uloží se znovu.
    - **Dlouhá jména v řádcích seznamů** (Dnes, Sklad, Objednávky, Zákazníci) se zalomí místo useknutí s „…“ (pravidlo ze `styl.css` přepsané v `<style>` produktu).
    - **Na telefonu** má stránka `scroll-padding-bottom`. Prvek, ke kterému se posune (fokus, Tab), tak nezůstane schovaný pod spodní lištou a menu. Dřív to bylo „Převést starý seznam“ v prázdném stavu Dnes.
18. **Generátory ani kontroly stavitel nespustil** (Python ani node tu neběží). Před CI je musí pustit člověk:
    - `python vykresli_napovedu.py`, `python vykresli_zasady.py`, `python vykresli_seo.py`, `python vykresli_aplikaci.py` (změnil se `aplikace.dlouhy_popis` a `napoveda.json`);
    - pak `python kontrola_manifestu.py` (včetně `web/ai-funkce.json` a `node --check web/import.js`), `python kontrola_jazyku.py`, `python uat_kontrola.py`, `python bezpecnostni_kontrola.py` a `python vizualni_kontrola.py --prihlasit`.