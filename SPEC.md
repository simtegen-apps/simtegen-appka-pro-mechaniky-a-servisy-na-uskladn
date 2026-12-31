# Specifikace — build 44

Anglická verze přestane tvrdit, že dokumenty jsou jen česky. Patička bude mít anglické odkazy Help · Privacy · Terms · DPA · Withdrawal (in Czech) a DPA otevře anglickou smlouvu o zpracování. Zmizí i mylný dovětek u objednávky a mylná věta u přihlášení. Kontrola kódu ukázala jednu výjimku: přihlašovací e-mail anglicky je, ale stránka s potvrzovacím tlačítkem, kterou odkaz otevře, je v Pneuskladu stále česky. Anglický text na ni proto pravdivě upozorní. Obrazovky české verze se nemění.

## Placená hodnota (proč přijde druhý nákup)
Servis platí za přehled, čí kola kde leží, za štítky a za přípravu kol na zítřek, a předplatné obnovuje, dokud kola skladuje. Tato oprava odstraňuje důvod, proč by anglicky mluvící servis před objednáním zaváhal: podmínky, zásady i smlouvu o zpracování si přečte ve svém jazyce.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová: pryž a výstražné štítky v dílně), na papíře #f6f4ef má kontrast 4,7:1. web/styl.css, web/produkt.css a DESIGN.md se nemění.

Žádná nová obrazovka, tlačítko ani pole. Mění se jen slova a cíle odkazů v angličtině.

1. PATIČKA (na úvodu a na obrazovce Účet a data)
- Anglicky: Help · Privacy · Terms · DPA · Withdrawal (in Czech) · Report a problem. Úvod „In Czech:“ zmizí.
- Česky beze změny: Nápověda · Zásady · Podmínky · Smlouva o zpracování · Odstoupení · Nahlásit chybu.
- Poznámka „(in Czech)“ zůstává jen u Withdrawal, protože samostatný formulář odstoupení anglickou verzi nemá.
- V aplikaci z Google Play zůstávají Terms a Withdrawal skryté jako dosud.

2. ÚVOD (typ přehled, hlavní akce „Start free“)
- Po odeslání odkazu anglicky: „Done — the sign-in link is in your e-mail. The link opens a page in Czech: tap „Přihlásit se“ (Sign in).“
- Česky zůstává jen „Hotovo — přihlašovací odkaz najdete v e-mailu.“
- Cena, pole pro e-mail i tlačítko beze změny.

3. PŘEDPLATNÉ (typ přehled, hlavní akce „Order with obligation to pay“)
- Věta pod objednávkou anglicky končí „… and the privacy policy.“ bez „(both in Czech)“. Znění souhlasu spotřebitele se nemění.

4. NÁPOVĚDA, anglická část, téma „The app in English“: opraví se jedna mylná věta.

NAVIGACE beze změny: Dnes · Sklad · Objednávky · Nastavení. ROZLOŽENÍ na telefonu, tabletu i notebooku beze změny; patička se na úzkém displeji zalomí jako dosud. PRÁZDNÝ, NAČÍTACÍ A CHYBOVÝ STAV všech obrazovek beze změny. Zákazník nic nekreslí, takže obrazovka typu nástroj nevzniká.

## Jednoduchost
- Hlavní úkol: Otevřu si v anglické verzi z patičky na obrazovce Účet a data smlouvu o zpracování údajů a čtu ji anglicky.
- Klepnutí k němu: 3
- Schované: Nic nového se neschovává. Patička je jako dosud vidět jen na úvodu a na obrazovce Účet a data (Nastavení → Účet a data).
- Schované: Terms a Withdrawal zůstávají v aplikaci z Google Play skryté, protože popisují placení fakturou.
- Nestaví se: Překlad stránky „Přihlásit se jako …?“ (functions/api/overeni.js) do angličtiny: zadání říká nic dalšího neměnit a jde o přihlašovací kód. Anglický text na ni zatím pravdivě upozorní. Po jejím překladu by věta i oba klíče mohly zmizet.
- Nestaví se: Přihlašovací e-mail podle ručně zvoleného jazyka aplikace místo jazyka prohlížeče: změna chování mimo zadání.
- Nestaví se: Anglický formulář odstoupení: samostatná anglická stránka neexistuje a zadání pro takový případ chce poznámku in Czech. Anglické znění formuláře je už součástí anglických podmínek (Terms).
- Nestaví se: Oprava české nápovědy, která také tvrdí, že podmínky a zásady jsou jen česky: zadání zakazuje měnit českou verzi.
- Nestaví se: Úprava web/simtegen.js, aby anglickou smlouvu o zpracování znala šablona: soubor patří šabloně, stačí jeden řádek v produktu.

## Plán
1. PATIČKA (web/index.html)
- Odstranit <span id="pat-cesky" data-t="pat.cesky" hidden>.
- Odkazům Zásady, Podmínky, Smlouva o zpracování a Odstoupení přidat data-t (pat.zasady, pat.podminky, pat.smlouva, pat.odstoupeni) a odebrat lang="cs". České texty, pořadí, oddělovače, data-objednavka i výchozí href zůstávají. Smlouva dostane id="pat-smlouva".
- Nápověda: řetězec <a href="napoveda.html">Nápověda</a> musí zůstat znak po znaku, hlídá ho vykresli_napovedu.py. data-t proto nesmí na odkaz. Nesmí ani na obalující span: překladač by „Help“ připsal za odkaz. Span dostane jen id="pat-napoveda" místo lang="cs" a text doplní skript (krok 2).
- Přepsat komentář nad patičkou, který tvrdí, že dokumenty jsou jen česky.

2. SKRIPT (web/pneusklad.js, funkce vykresliJazyk)
- Místo řádku s pat-cesky: když jazyk není čeština, nastavit odkazu uvnitř #pat-napoveda text SimteGen.t("pat.napoveda") a odkazu #pat-smlouva href data-processing-agreement.html. V češtině funkce nedělá nic.
- Privacy a Terms na privacy.html a terms.html už přepíná šablona (pravniVJazyce v simtegen.js), smlouvu o zpracování ale nezná. simtegen.js patří šabloně a neupravuje se.

3. TEXTY (web/texty.js)
- Smazat v obou jazycích pat.cesky a pred.cesky_dovetek.
- Přidat v obou jazycích: pat.napoveda (Nápověda / Help), pat.zasady (Zásady / Privacy), pat.podminky (Podmínky / Terms), pat.smlouva (Smlouva o zpracování / DPA), pat.odstoupeni (Odstoupení / Withdrawal (in Czech)).
- uvod.email_cesky anglicky nově: „The link opens a page in Czech: tap“. Klíč uvod.email_cesky_konec „(Sign in).“ zůstává. Oba se dál používají, proto se nemažou. Jejich české znění se nikde nezobrazuje a nemění se.

4. PŘEDPLATNÉ (web/index.html)
- Odstranit <span data-t="pred.cesky_dovetek"></span>. Tečka za odkazem zůstane. Opravit komentář nad větou.

5. PŘIHLÁŠENÍ (web/prihlaseni.js)
- Jen opravit komentář: e-mail anglicky je, česky je stránka /api/overeni. Chování se nemění.
- Před úpravou znovu ověřit, že functions/api/overeni.js vrací českou stránku. Kdyby ji mezitím obnova šablony vyměnila za anglickou, smazat celou větu i oba klíče uvod.email_cesky*.

6. NÁPOVĚDA (napoveda.json, jen část en)
- Větu „The sign-in e-mail, terms and privacy policy stay in Czech. What you type is not translated.“ nahradit: „The terms, privacy policy and data processing agreement are in English too. The page that confirms signing in and the withdrawal form are in Czech. What you type is not translated.“
- Spustit vykresli_napovedu.py. V web/napoveda.html se smí změnit jen tento řádek.

7. SCÉNÁŘE (uat/scenare.json), jeden nový scénář, vše jako „nikdo“
- GET /: obsahuje české odkazy patičky i klíče pat.zasady, pat.podminky, pat.smlouva, pat.odstoupeni a <a href="napoveda.html">Nápověda</a>; neobsahuje pat-cesky ani pred.cesky_dovetek.
- GET /texty.js: obsahuje anglické názvy a „Withdrawal (in Czech)“; neobsahuje „In Czech:“, „(both in Czech)“ ani „The e-mail is in Czech“.
- GET /pneusklad.js: obsahuje data-processing-agreement.html.
- GET /data-processing-agreement (bez .html, scénáře nesledují přesměrování): 200, lang="en" a „Data processing agreement“.
- Stávající scénáře oddělení účtů A a B zůstávají.

8. DOKUMENTACE
- README, oddíl Angličtina: opravit odrážku „Česky zůstávají“ (nově stránka /api/overeni, web/play.js, e-maily k fakturační objednávce a formulář odstoupení) a připsat, proč text Help a cíl DPA nastavuje skript.
- SPEC.md nahradit touto specifikací s číslem aktuální stavby v nadpisu i v README a ověřit, že text nemluví o jiné.
- play/co_je_noveho.txt: „V anglické verzi jsou odkazy v patičce anglicky a smlouva o zpracování údajů se otevře v angličtině. Česká verze i vaše data zůstávají beze změny.“

9. KONTROLY
- Spustit vykresli_zasady.py, vykresli_aplikaci.py, kontrola_manifestu.py, kontrola_jazyku.py, uat_kontrola.py, bezpecnostni_kontrola.py a vizualni_kontrola.py.
- Porovnat českou obrazovku úvodu, Účtu a Předplatného před stavbou a po ní: text i vzhled musí být stejné.

DATOVÝ MODEL beze změny: žádná nová tabulka, pole, migrace, retence, příjemce ani cookie. Nevzniká nové zpracování údajů, takže ani nové datum účinnosti.

## Soubory
- web/index.html (patička, dovětek u objednávky, komentáře)
- web/pneusklad.js (vykresliJazyk: text Help a cíl DPA v angličtině)
- web/texty.js (dva klíče pryč, pět nových, jedna opravená anglická věta)
- web/prihlaseni.js (jen komentář)
- napoveda.json (jedna anglická věta)
- web/napoveda.html (vygeneruje vykresli_napovedu.py)
- uat/scenare.json
- play/co_je_noveho.txt
- README.md
- SPEC.md

## Rizika
- Zadání předpokládá, že přihlášení je celé anglicky. Není: e-mail ano, ale stránku „Přihlásit se jako …?“ vrací vlastní kód produktu (functions/api/overeni.js) vždy česky. Kdyby se věta u přihlášení jen smazala, anglický zákazník by na ni narazil bez varování. Proto se opravuje, nemaže.
- Jazyk přihlašovacího e-mailu se řídí jazykem prohlížeče. Kdo si angličtinu zvolil ručně v českém prohlížeči, dostane e-mail česky. Nový text proto o jazyku e-mailu nic netvrdí.
- Oprava věty v nápovědě není v bodech 1 a 2 výslovně jmenovaná. Je zařazená, protože říká přesně to nepravdivé tvrzení, které zadání chce odstranit, a odkaz Help na ni vede. Kdo ji nechce, škrtne krok 6.
- Privacy a Terms přepíná na anglické stránky šablona až po ověření, že existují. Při výpadku sítě v té chvíli odkaz vede na českou verzi. Tak se to chová už dnes.
- Anglické názvy a cíl DPA doplňuje prohlížeč, testy API vidí jen zdrojové soubory. Výsledek je nutné projít ručně.
- Věta po odeslání odkazu se v náhledu neukáže, protože náhled vrací odkaz přímo na stránku. Ověří se na místní kopii s nahrazenou odpovědí a po vydání v ostrém provozu.

## Jak ověřit
ANGLICKY, na telefonu (390 px), pak na tabletu a notebooku:
1. Otevřete úvod s ?jazyk=en. V patičce je Help · Privacy · Terms · DPA · Withdrawal (in Czech) · Report a problem a nikde „In Czech:“.
2. Klepněte postupně na všechny odkazy. Help, Privacy, Terms a DPA otevřou anglický text, DPA má nadpis „Data processing agreement“. Withdrawal otevře český formulář.
3. V Help najděte „The app in English“: poslední řádek už netvrdí, že podmínky a zásady jsou jen česky.
4. Přihlaste se a otevřete Settings → Account and data. Patička je stejná jako na úvodu.
5. Otevřete Předplatné. Věta pod objednávkou končí „privacy policy.“ bez „(both in Czech)“ a oba odkazy vedou na anglické stránky.
6. Po vydání si na úvodu nechte poslat odkaz. Věta pod polem říká, že odkaz otevře stránku v češtině, a jmenuje tlačítko „Přihlásit se“. Stránka po otevření odkazu tomu odpovídá.

ČESKY:
7. Zopakujte kroky 1 až 5 s ?jazyk=cs. Texty, pořadí i cíle odkazů jsou stejné jako před stavbou a po odeslání odkazu se ukáže jen „Hotovo — přihlašovací odkaz najdete v e-mailu.“

BEZE ZMĚNY:
8. Ve výpisu změn nejsou data-manifest.json, web/cenik.json, právní stránky, migrace, styly ani web/simtegen.js.

## Akceptační scénáře (CI je spustí proti API)
- Anglicky mluvící návštěvník — otevře úvod s ?jazyk=en — v patičce vidí Help, Privacy, Terms, DPA a Withdrawal (in Czech) a nikde úvod „In Czech:“.
- Anglicky mluvící správce — klepne v patičce na DPA — otevře se anglická stránka Data processing agreement.
- Anglicky mluvící správce — otevře Předplatné na webu — věta pod objednávkou odkazuje na podmínky a zásady bez dovětku „(both in Czech)“.
- Anglicky mluvící návštěvník — nechá si poslat přihlašovací odkaz — nedočte se, že e-mail je česky, ale že odkaz otevře stránku v češtině a na které tlačítko klepnout.
- Český návštěvník — otevře úvod — v patičce vidí beze změny Nápověda, Zásady, Podmínky, Smlouva o zpracování a Odstoupení se stejnými cíli odkazů.
- Účet B — hledá ve skladu sadu účtu A — sadu účtu A neuvidí.

## Co se při stavbě upřesnilo
- Persony, anglický úvod: návštěvník s českým prohlížečem vidí úvod česky, i v anonymním okně. Anglicky se otevře v prohlížeči s jiným jazykem než češtinou a slovenštinou, na adrese /?jazyk=en, nebo z anglické stránky /en tlačítkem „Open the app“. Přepínač na úvod ani do patičky nepřibyl: změnil by českou verzi, což zadání zakazuje, a DESIGN.md ho tam nedovoluje. Ruční volba v Účtu do anonymního okna nepřechází.
- Odkaz Help v anglické patičce otevře nápovědu s ?jazyk=en. Bez toho se z adresy /?jazyk=en v českém prohlížeči otevřela česky.
- Smlouva Data processing agreement je právní text z generátoru. Limity délky vět pro obrazovky aplikace se na ni nevztahují a nezkracuje se.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._