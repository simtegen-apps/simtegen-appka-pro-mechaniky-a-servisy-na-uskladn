# Specifikace — build 24

Pneusklad dostane jednu novou veřejnou stránku web/kontakt.html „Kontakt a nahlášení obsahu“. Bude na ní e-mail kontaktního místa SimteGen z konfigurace firmy (data-manifest.json → kontakt_email, tedy support@simtegen.com), jazyky komunikace čeština a angličtina a věta, že odpovídá člověk, ne automat. Pod tím je formulář „Nahlásit nezákonný obsah“ (odkaz nebo ID záznamu, zdůvodnění, jméno, e-mail, prohlášení o dobré víře). Platné oznámení se složí do e-mailu na kontaktní adresu a otevře se v poště oznamovatele. Stránka mu pak ukáže potvrzení a celý text oznámení. Odkaz na stránku přibude do Nastavení a do patičky. Nic se neukládá: manifest, migrace, zásady, přihlášení, platby ani mazání dat se nemění. Automatické odeslání serverem a automatický potvrzovací e-mail stavba vynechává, protože by vyžadovaly zakázané změny (pole vynechano).

## Placená hodnota (proč přijde druhý nákup)
Placená hodnota se nemění: Standard 129 Kč měsíčně za provozovnu za evidenci čích kol kde leží, tisk štítků a objednávky s připomínkou přípravy kol. Druhý nákup přichází každou sezónu, po kterou servis kola fyzicky skladuje. Tahle změna novou placenou hodnotu nepřidává. Plní zákonnou povinnost kontaktního místa a mechanismu oznámení, bez kterých by produkt nesměl dál běžet a prodávat se.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová, pryž a výstražné štítky v dílně). Kontrast na papíře #f6f4ef je asi 4,7:1, tedy ≥ 4,5:1. web/styl.css, web/produkt.css ani DESIGN.md se nemění. Nová třída ani barva nepřibývá. Použijí se jen .sekce/.sekce-titulek, .pole, .volba, .karta/.radky, .hlaska (uspech/chyba), .lista-dole, .tlacitko/.tlacitko.vedlejsi, .mrizka .s4/.s8, .seznam/.radek a .paticka.

TYP OBRAZOVEK: zákazník nic neskládá ani nekreslí, takže nástroj (výkres) nepřibývá. Nová stránka je PŘEHLED.

NOVÁ STRÁNKA web/kontakt.html „Kontakt a nahlášení obsahu“, typ přehled, dvě sekce, bez čísla (žádné nenese informaci). Jedna věc, kvůli které existuje: dát úřadům i veřejnosti kontakt a cestu, jak nahlásit nezákonný obsah. Je dostupná bez přihlášení na stálé adrese /kontakt.html.
- Kostra podle DESIGN.md: viewport, application-name „Pneusklad“, styl.css, produkt.css, simtegen.js a texty.js. Je to samostatná stránka, ne obrazovka v index.html, protože ji musí otevřít i oznamovatel bez účtu a úřad.
- Bez spodního menu. Hlavička .hlavicka má h1 „Kontakt a nahlášení obsahu“, odkaz zpět „← Pneusklad“ (index.html; na telefonu i v aplikaci z Google Play funguje i systémové Zpět) a tlačítko .nahlasit-chybu.
- Sekce 1 „Kontaktní místo“ (karta .radky):
  - E-mail: odkaz mailto:support@simtegen.com. Adresa je opsaná z data-manifest.json kontakt_email a tentýž údaj deploy předává jako KONTAKT_EMAIL. Na stránce je adresa jen v tomto jednom prvku #kontakt-email a skript ji čte z jeho href.
  - Jazyky: čeština, angličtina.
  - Jedna věta: „Odpovídá člověk ze SimteGen, ne automat.“
- Sekce 2 „Nahlásit nezákonný obsah“: &lt;form data-formular id="kontakt-formular"&gt; bez data-koncept, protože koncept by byl úložiště v prohlížeči a vyžadoval by změnu manifestu. Pole .pole s label:
  - „Odkaz nebo ID záznamu“ (#kontakt-odkaz, required, maxlength 300, placeholder „např. kód sady 26-0001 nebo adresa stránky“);
  - „Proč je obsah nezákonný“ (#kontakt-duvod, textarea, required, minlength 20, maxlength 1500);
  - „Vaše jméno“ (#kontakt-jmeno, required, maxlength 100);
  - „Váš e-mail“ (#kontakt-email-oznamovatele, type=email, required);
  - .volba (#kontakt-dobra-vira, required): „Prohlašuji v dobré víře, že údaje v oznámení jsou přesné a úplné.“
  Jedna věta nápovědy: „Oznámení se otevře ve vašem e-mailu, odešlete ho tam.“ Vysvětlujícího textu je dohromady pod 50 slov a žádná věta nemá přes 20 slov.
- Hlavní akce (jediné černé tlačítko, v .lista-dole): „Odeslat oznámení e-mailem“ (#kontakt-odeslat). Po platném odeslání skript složí mailto: s adresou z #kontakt-email. Předmět je „Oznámení nezákonného obsahu – Pneusklad“. Tělo obsahuje odkaz/ID, zdůvodnění, jméno, e-mail, prohlášení o dobré víře, datum a čas a jazyk stránky. Skript pak nastaví location.href. Nepoužije se &lt;form action="mailto:"&gt;, protože CSP form-action 'self' by ho zablokovalo. Hodnoty se do stránky vkládají jen přes textContent/value.
- Stavy:
  - Prázdný: pole jsou prázdná, nápověda je vidět a tlačítko je aktivní. Chyby ukáže SimteGen.formular až po opuštění pole nebo při odeslání, pod polem, a kurzor skočí na první chybné pole.
  - Načítání: stránka nic nenačítá ze serveru, takže .kostra není potřeba. Po klepnutí má tlačítko aria-busy, dokud se neotevře e-mail (nejdéle 2 s).
  - Chyba: validace u polí (vlastní věty v data-chyba, např. „Napište, proč je obsah nezákonný (aspoň 20 znaků).“, „Potvrďte prosím prohlášení o dobré víře.“). Když se pošta neotevře (stránka zůstane viditelná a document.hidden je po 2 s pořád false), ukáže se .hlaska.chyba „E-mail se neotevřel. Zkopírujte text a pošlete ho na support@simtegen.com.“ a vedlejší „Zkopírovat text oznámení“. Vyplněné nic nezmizí.
  - Úspěch: formulář se schová a ukáže se .hlaska.uspech „Oznámení je připravené ve vašem e-mailu. Po odeslání vám přijetí potvrdíme e-mailem.“ Pod ní je text oznámení ke kontrole (.karta .radky, jen textContent) a vedlejší „Zkopírovat text oznámení“ a „Upravit oznámení“ (vrátí vyplněný formulář).
- Patička stránky .paticka: Nápověda · Zásady · Smlouva o zpracování · Nahlásit chybu. Bez Podmínek a Odstoupení, takže v aplikaci z Google Play nevede nic k placení mimo Google Play. Stránka nemá data-objednavka, cenu ani platbu.
- Rozložení:
  - telefon &lt; 768: jeden sloupec, nejdřív Kontaktní místo, pak formulář, hlavní akce v .lista-dole v dosahu palce;
  - tablet 768–1199: .mrizka, vlevo .s4 Kontaktní místo, vpravo .s8 formulář. Po odeslání je vpravo potvrzení a text oznámení;
  - notebook ≥ 1200: totéž v obsahu do 1200 px. Žádné roztažené pole přes celou šířku, nic nepřetéká.

ZMĚNY STÁVAJÍCÍCH OBRAZOVEK (jen vstup):
- Nastavení (přehled, beze změny typu i hlavní akce „Uložit nastavení“): do .seznam v sekci Účet za „Účet a data“ přibude řádek &lt;a class="radek" href="kontakt.html" id="nast-kontakt"&gt;. Text je „Kontakt a nahlášení obsahu“ s podřádkem „E-mail a nahlášení nezákonného obsahu“ a šipkou ›. Vidí ho všechny role (správce, mechanik, jen čtení, člen týmu) i ukázkový účet a funguje i po konci předplatného.
- Patička index.html (jen na úvodu a v Účtu a datech, jak říká DESIGN.md): před „Nahlásit chybu“ přibude „· Kontakt a nahlášení obsahu“ (href="kontakt.html", data-t). Nepřihlášený se tak dostane na stránku z úvodní obrazovky na jedno klepnutí.
- Ostatní obrazovky (Načítání, Úvod a přihlášení, Dnes, Sklad, Zákazníci, Zákazník, Nová sada, Sada, Objednávky, Nová objednávka, Příprava kol, Sezónní přehled, Převést seznam, Tým, Účet a data, Předplatné) se nemění, typy, hlavní akce i stavy zůstávají podle SPEC buildu 23. Beze změny zůstává volání POST /api/navsteva {stranka:"uvod"}, data-ukazka, data-ukazkova-data, data-objednavka, data-predplatne-play a přihlašovací formulář na úvodu.

NAVIGACE: beze změny 4 položky (Dnes · Sklad · Objednávky · Nastavení). Kontakt je z Nastavení na 1 klepnutí a z patičky úvodu na 1 klepnutí. Nahlášení trvá 2 klepnutí po vyplnění (Nastavení → Kontakt… → Odeslat oznámení e-mailem). Placená hodnota (sklad, štítky) zůstává na 1–3 klepnutí jako dosud.

UKÁZKOVÝ ÚČET (poučení firmy): akce jde dokončit i v ukázce bez dat. Ve „Vyzkoušet ukázku“ i po „Naplnit ukázkovými daty“ vede Nastavení → řádek „Kontakt a nahlášení obsahu“ → formulář → tlačítko „Odeslat oznámení e-mailem“. Placeholder ukazuje vzorové ID „26-0001“. Žádné automatické předvyplnění: vymyšlená oznámení by chodila do skutečné schránky kontaktního místa.

TEXTY: každý nový text je česky v HTML s data-t a v obou jazycích ve web/texty.js. Klíče:
- kontakt.nadpis „Kontakt a nahlášení obsahu“ / „Contact and content reporting“;
- kontakt.misto „Kontaktní místo“ / „Point of contact“;
- kontakt.jazyky „Čeština, angličtina“ / „Czech, English“;
- kontakt.clovek „Odpovídá člověk ze SimteGen, ne automat.“ / „A person at SimteGen replies, not a bot.“;
- kontakt.nahlasit „Nahlásit nezákonný obsah“ / „Report illegal content“;
- kontakt.odkaz, kontakt.duvod, kontakt.jmeno, kontakt.email, kontakt.dobra_vira, kontakt.odeslat „Odeslat oznámení e-mailem“ / „Send the report by e-mail“;
- kontakt.pripraveno, kontakt.neotevreno, kontakt.zkopirovat, kontakt.upravit, kontakt.predmet a kontakt.telo_* (popisky v těle e-mailu);
- nast.kontakt, nast.kontakt_popis, pat.kontakt.
Tělo e-mailu je v jazyce stránky. Chyby API nepřibývají, stránka žádné API nevolá.

## Plán
1. web/kontakt.html (nový):
   - Kostra podle DESIGN.md: viewport, application-name, simtegen-verze, styl.css, produkt.css, simtegen.js, texty.js, .nahlasit-chybu v hlavičce i patičce.
   - Hlavička: h1 a odkaz „← Pneusklad“.
   - .mrizka se sekcí .s4 Kontaktní místo (#kontakt-email s href mailto:support@simtegen.com podle data-manifest.json kontakt_email, jazyky, věta o člověku) a sekcí .s8 &lt;form data-formular id="kontakt-formular"&gt; s pěti poli z designu (required, minlength, maxlength, type=email, data-chyba).
   - Skryté bloky #kontakt-hotovo (.hlaska.uspech, text oznámení v .karta .radky, vedlejší Zkopírovat a Upravit) a #kontakt-neotevreno (.hlaska.chyba, vedlejší Zkopírovat).
   - .lista-dole s jediným .tlacitko „Odeslat oznámení e-mailem“.
   - Patička bez Podmínek a Odstoupení.
   - Žádná barva v HTML, žádný data-koncept, žádné volání /api/navsteva ani jiné měření.
2. Inline skript v kontakt.html (CSP 'unsafe-inline' ho dovoluje; samostatný soubor nepřidávat):
   - SimteGen.formular(form); při submit preventDefault, sestavení předmětu a těla z hodnot (texty přes SimteGen texty, jazyk stránky) a encodeURIComponent.
   - Adresu vezme z href prvku #kontakt-email. Pak location.href = "mailto:…?subject=…&amp;body=…".
   - Hned potom ukáže #kontakt-hotovo a text oznámení přes textContent.
   - Za 2 s, když je document.hidden pořád false, ukáže i #kontakt-neotevreno.
   - „Zkopírovat text oznámení“ = navigator.clipboard.writeText s potvrzením přes toast. Když schránka nejde, text se označí v poli jen ke čtení.
   - „Upravit oznámení“ vrátí formulář s hodnotami.
   - Nic se neposílá na /api, nic se neukládá do localStorage ani cookies.
3. web/index.html:
   - v obrazovka-nastaveni do .seznam za #nast-ucet řádek &lt;a class="radek" id="nast-kontakt" href="kontakt.html"&gt; (data-t nast.kontakt, nast.kontakt_popis), bez .jen-spravce a .jen-zapis;
   - v &lt;footer class="paticka"&gt; před tlačítko Nahlásit chybu odkaz &lt;span aria-hidden="true"&gt;·&lt;/span&gt; &lt;a href="kontakt.html" data-t="pat.kontakt"&gt;Kontakt a nahlášení obsahu&lt;/a&gt;;
   - nic dalšího: zapisNavstevu (POST /api/navsteva {stranka:"uvod"}), přihlašovací formulář, data-ukazka, data-ukazkova-data, data-objednavka a data-predplatne-play zůstávají.
4. web/texty.js: všechny klíče kontakt.*, nast.kontakt, nast.kontakt_popis a pat.kontakt v cs i en se stejnými {proměnnými}.
5. uat/scenare.json: scénáře z pole akceptace (GET /kontakt.html, GET /index.html, GET /texty.js, oddělení účtů a regrese sad).
6. play/co_je_noveho.txt: „V Nastavení najdete Kontakt a nahlášení obsahu: e-mail kontaktního místa a formulář pro nahlášení nezákonného obsahu.“
7. SPEC.md vloží firma (schválená specifikace). Stavitel nastaví v nadpisu SPEC.md a v README číslo aktuálního buildu: poslední commity nesou build 23, tahle stavba je další v řadě. Pak projde zbytek textu, jestli nemluví o jiném buildu. README dostane krátkou sekci „Kontakt a nahlášení obsahu (build N)“. Uvede v ní, že adresa v kontakt.html je opsaná z data-manifest.json kontakt_email a při její změně se musí přepsat. Do SPEC.md stavitel připíše odchylku od podnětu: oznámení i potvrzení jdou e-mailem oznamovatele (mailto) a přijetí potvrzuje člověk. Automatické odeslání je ve vynechano.
8. data-manifest.json, migrace, zásady, functions/, pneusklad.js, simtegen.js, play.js, AI soubory ani .github se nemění. Nic se neukládá a ven se nevolá nic nového.
9. Kontroly pustí člověk (Python ani node tu neběží): python kontrola_manifestu.py (včetně node --check skriptů v HTML), kontrola_jazyku.py, uat_kontrola.py, bezpecnostni_kontrola.py a vizualni_kontrola.py --prihlasit. Generátory zásad pouštět netřeba, manifest se nemění.

## Soubory
- web/kontakt.html (nový; otevírá ho odkaz z řádku v Nastavení a z patičky index.html, adresa /kontakt.html)
- web/index.html
- web/texty.js
- uat/scenare.json
- play/co_je_noveho.txt
- SPEC.md
- README.md

## Rizika
- Odeslání stojí na poště oznamovatele (mailto). Na počítači bez poštovního programu se nic neotevře. Proto je tu detekce po 2 s, hláška s adresou a „Zkopírovat text oznámení“. V aplikaci z Google Play otevře mailto e-mailovou aplikaci telefonu.
- Potvrzení přijetí e-mailem posílá člověk ze SimteGen, ne automat. Schránku support@simtegen.com musí někdo číst a potvrzovat bez zbytečného odkladu (provozní závazek firmy). Automatické potvrzení je ve vynechano.
- Stránka na obrazovce potvrzuje jen, že je oznámení „připravené ve vašem e-mailu“. Přijetí nepotvrzuje, protože aplikace neví, zda ho oznamovatel opravdu odeslal. Doslovné „zobraz potvrzení přijetí“ z podnětu by bez serveru nebylo pravdivé.
- E-mail kontaktního místa je v kontakt.html opsaný z data-manifest.json kontakt_email, protože veřejný endpoint by vyžadoval změnu manifestu (verejna_api). Při změně adresy v manifestu se musí přepsat. Rozchod chytí akceptační scénář, který adresu hledá.
- Délka mailto URL: některé pošty usekají nad ~2000 znaků. Proto zdůvodnění max 1500 znaků, odkaz max 300 a jméno max 100. Celý text jde vždy zkopírovat.
- Formulář chce jméno a e-mail povinně, jak říká podnět. DSA (čl. 16 odst. 2 písm. c) u oznámení zneužívání dětí jméno a e-mail nevyžaduje, právník by měl potvrdit, zda tuto výjimku zohlednit.
- Údaje oznamovatele (jméno, e-mail) zpracuje SimteGen ve své schránce. Zásady o oznamovatelích samostatně nemluví (zásady se měnit nesmí, viz vynechano).
- ID záznamu je volný text. Aplikace nic nedohledává ani neověřuje, takže stránka nic neprozradí o cizích záznamech.
- Pravidlo nejvýš 50 slov vysvětlování na obrazovku: na stránce je jen věta o člověku a nápověda formuláře. Prohlášení o dobré víře je popisek volby.
- Generátory ani kontroly tu nejdou spustit, před CI je musí pustit člověk.

## Jak ověřit
1. Telefon, nepřihlášený (web i aplikace z Google Play): otevřít úvod a v patičce klepnout na „Kontakt a nahlášení obsahu“. Musí být vidět e-mail support@simtegen.com, „Čeština, angličtina“ a „Odpovídá člověk ze SimteGen, ne automat.“
2. Klepnout na „Odeslat oznámení e-mailem“ s prázdným formulářem: kurzor skočí na „Odkaz nebo ID záznamu“ a chyby jsou pod poli. Bez zaškrtnutého prohlášení o dobré víře se nic neodešle.
3. Vyplnit vymyšlené údaje (ID 26-0001, zdůvodnění aspoň 20 znaků, Jan Testovací, jan@example.cz), zaškrtnout prohlášení a odeslat. Otevře se pošta s adresátem support@simtegen.com, předmětem „Oznámení nezákonného obsahu – Pneusklad“ a všemi údaji v těle. Po návratu je na stránce „Oznámení je připravené ve vašem e-mailu…“ a text oznámení.
4. Notebook bez poštovního programu: po odeslání se do 2 s ukáže hláška „E-mail se neotevřel…“. „Zkopírovat text oznámení“ vloží celý text do schránky.
5. Přihlášený účet (mechanik i jen čtení) a ukázka „Vyzkoušet ukázku“: Nastavení → řádek „Kontakt a nahlášení obsahu“ vede na stejnou stránku a „← Pneusklad“ i systémové Zpět vrací do aplikace.
6. Tablet a notebook: kontakt vlevo (.s4), formulář vpravo (.s8), nic nepřetéká. ?jazyk=en: všechny texty stránky i tělo e-mailu anglicky.
7. V aplikaci z Google Play nevede z kontakt.html nic k placení (žádné Podmínky, Odstoupení ani cena).
8. Regrese: úvod dál volá POST /api/navsteva, přihlášení, Nová sada, tisk štítku, objednávky a Převést seznam fungují jako v buildu 23.
9. Zelené CI: kontrola manifestu (design nové stránky, syntaxe inline skriptu), jazyků, UAT, bezpečnostní a vizuální kontrola.

## Akceptační scénáře (CI je spustí proti API)
- Nepřihlášený návštěvník otevře GET /kontakt.html a musí dostat 200 se stránkou, která obsahuje e-mail support@simtegen.com shodný s kontakt_email v data-manifest.json, jazyky „čeština“ a „angličtina“ a větu „Odpovídá člověk ze SimteGen, ne automat.“
- Nepřihlášený návštěvník otevře GET /kontakt.html a musí vidět formulář „Nahlásit nezákonný obsah“ s povinnými poli kontakt-odkaz, kontakt-duvod, kontakt-jmeno, kontakt-email-oznamovatele (type=email) a zaškrtnutím kontakt-dobra-vira a s jediným hlavním tlačítkem „Odeslat oznámení e-mailem“, které skládá mailto: bez volání /api.
- Nepřihlášený návštěvník otevře GET /index.html a musí v ní najít odkaz href="kontakt.html" v řádku Nastavení (id nast-kontakt) i v patičce a dál volání POST /api/navsteva {stranka:"uvod"}, data-ukazka a data-ukazkova-data.
- Nepřihlášený návštěvník otevře GET /texty.js a musí najít klíč kontakt.nadpis česky „Kontakt a nahlášení obsahu“ i anglicky „Contact and content reporting“ a klíč kontakt.odeslat v obou jazycích.
- Účet A založí sadu přes POST /api/sady a v GET /api/sady ji musí vidět s kódem a rozměrem, takže placená evidence po změně funguje dál.
- Účet B pošle GET /api/sady a nesmí vidět žádnou sadu účtu A, zatímco účet A je dál vidí všechny.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._

## Co se při stavbě oproti specifikaci změnilo

0. **Odchylka od podnětu (k vrácení majiteli, viz vynechano).** Oznámení odchází z pošty oznamovatele (`mailto:`). Stránka potvrzuje jen, že je oznámení připravené v e-mailu. Přijetí oznamovateli potvrzuje e-mailem člověk ze SimteGen. Automatické odeslání ani automatické potvrzení serverem tu není, protože by potřebovaly veřejný zapisující endpoint a změnu zásad.
1. **Navigace místo samotného odkazu „← Pneusklad“ v hlavičce.** Kostra z DESIGN.md a pravidla stavby chtějí na každé stránce `.navigace` s „Nahlásit chybu“. Stránka proto má stejné menu jako Nápověda:
   - „Zpět do aplikace“, „Kontakt a nahlášení obsahu“ (aktivní) a Nahlásit chybu;
   - na telefonu je to spodní pás. `.lista-dole` s hlavní akcí stojí nad ním (stejné pravidlo jako v `index.html`).
   - Krok 5 v „Jak ověřit“ tedy platí pro „Zpět do aplikace“ místo „← Pneusklad“.
2. **Patička stránky je Nápověda · Zásady · Nahlásit chybu, bez „Smlouvy o zpracování“.** Smlouva je pro servisy, ne pro oznamovatele, a v angličtině by vedla na český dokument. Podmínky a Odstoupení tam nejsou, jak chce spec. Odkaz na Zásady se v angličtině přepne na `privacy.html` (`simtegen.js`).
3. **Akceptační scénáře volají `GET /kontakt` a `GET /`**, ne `/kontakt.html` a `/index.html`. Cloudflare Pages adresy s `.html` přesměrovává (308) a `uat_kontrola.py` přesměrování nesleduje. Odkazy v aplikaci zůstávají `kontakt.html`.
4. **Neotevřená pošta se pozná i podle ztráty fokusu okna.** Kromě `document.hidden` se sleduje i `blur`, protože poštovní program na počítači stránku neskryje, jen jí vezme fokus.
5. **Vlastní hlášky polí** (zdůvodnění, prohlášení o dobré víře) nastaví skript z `texty.js`, aby byly v obou jazycích. Atribut `data-chyba` se nepřekládá. Ostatní pole mají přeložené obecné hlášky šablony.
6. **Kopírování bez schránky prohlížeče** ukáže text v dialogu `SimteGen.zeptej` (stejný vzor jako Doporučit kolegovi), ne v poli jen ke čtení. Úspěšné kopírování potvrdí `.toast`.
7. **E-mail oznamovatele má nejvýš 200 znaků** (spec délku neurčila), aby se `mailto:` vešlo do limitu pošty.
8. **Nápověda (`napoveda.json`)** se v seznamu souborů spec neobjevila, pravidla stavby ji ale chtějí podle změn. Nové téma nepřibylo. Téma „Jak nám napsat“ dostalo dva body o nahlášení obsahu (česky i anglicky).
9. **Generátory ani kontroly stavitel nespustil** (Python ani node tu neběží). Před CI je musí pustit člověk:
   - `python vykresli_napovedu.py` (změnil se `napoveda.json`) a `python vykresli_zasady.py` (manifest dostal `ucel_en` u Resendu, viz bod 10);
   - pak `python kontrola_manifestu.py`, `python kontrola_jazyku.py`, `python uat_kontrola.py`, `python bezpecnostni_kontrola.py` a `python vizualni_kontrola.py --prihlasit`.
10. **Opravné kolo po kontrole manifestu:**
   - `data-manifest.json`: služba Resend dostala `ucel_en`, tedy týž účel anglicky. Vyžádala si ho kontrola anglických zásad. Český účel ani nic jiného se nemění.
   - Akceptace „GET /index.html … data-ukazkova-data“: Pneusklad atribut `data-ukazkova-data` nikdy neměl. Ukázková data plní vlastní tlačítko „Naplnit ukázkovými daty“ (`#dnes-ukazka`) přes `/api/ukazkova-data`. Kdyby tlačítko atribut dostalo, převzal by ho šablonový `simtegen.js`: data by se nahrávala dvakrát a `styl.css` by tlačítko schovával. Scénář proto v technickém zápisu hledá `id="dnes-ukazka"`. Smysl kroku zůstává: tlačítko ukázkových dat je v aplikaci dál.