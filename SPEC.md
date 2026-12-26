# Specifikace — build 41

Částka předplatného bude jen ve web/cenik.json. Obrazovka Předplatné i objednávka ji dostanou ze serveru odtud, takže po změně ceny ukážou totéž co úvod. Když ceník nejde načíst nebo v něm varianta chybí, server objednávku odmítne srozumitelnou hláškou česky i anglicky a jinou částku nepoužije. Z testů, z popisů v manifestu a z README zmizí pevné ceny. Vzhled, ceny, zásady, podmínky a data zákazníků se nemění.

## Placená hodnota (proč přijde druhý nákup)
Servis platí měsíčně za přehled, čí kola kde leží, za štítky a za přípravu kol na zítřek, a obnovuje, dokud kola skladuje. Tato úprava zajistí, že při obnovení uvidí a objedná stejnou cenu, jakou ukazuje úvod.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová: pryž a výstražné štítky v dílně), v tmavém režimu #f07a45. Podle dosavadní specifikace má na papíře #f6f4ef kontrast asi 4,7:1. Soubory web/styl.css, web/produkt.css a DESIGN.md se nemění.

DOTČENÁ OBRAZOVKA: jen Předplatné (typ přehled), a to pouze zdrojem částky a chybovým stavem.
- Hlavní akce zůstává „Objednávka zavazující k platbě“.
- Varianty, délky, „Celkem k úhradě“ i rozpis vypadají stejně.
- V aplikaci z Google Play zůstává karta objednávky skrytá (data-objednavka).

STAVY obrazovky Předplatné:
- Načítání: beze změny, #pred-kostra.
- Prázdno: beze změny, žádné objednávky v historii.
- Chyba načtení předplatného: beze změny, „Zkusit znovu“.
- Nově ceník není k dispozici: místo částky zůstane „—“, varianty a délky jsou prázdné a ve stávajícím místě pro zprávy (#pred-zprava) je stávající věta „Ceník se nepodařilo načíst.“ Při každém dalším otevření obrazovky se ceník zkusí načíst znovu. Nový prvek ani styl nevzniká.
- Chybí jen jedna varianta: v nabídce se neukáže, ostatní fungují.
- Server objednávku odmítne: hláška ve stejném místě, vyplněné fakturační údaje zůstanou.

ÚVOD beze změny: cena přes data-cena="doporuceni", pod ní e-mail a přihlášení.

OSTATNÍ OBRAZOVKY beze změny:
- Přehledy: Dnes, Sklad, Zákazníci, Zákazník, Sada, Objednávky, Příprava kol, Sezónní přehled, Tým, Účet a data, Nastavení.
- Formuláře: Nová sada, Nová objednávka, Převést seznam.
Zákazník nic nekreslí, takže obrazovka typu nástroj nevzniká.

NAVIGACE beze změny: Dnes · Sklad · Objednávky · Nastavení.

ROZLOŽENÍ Předplatného beze změny: na telefonu jeden sloupec s hlavní akcí dole, na tabletu a notebooku stav účtu vlevo a objednávka vpravo.

## Plán
1. CENÍK NA SERVERU (cenik.js)
- Z variant smazat pole cena (tři částky). Názvy, jednotky, období, popisy i anglické texty zůstanou.
- Přidat funkci nactiCenik(env, request). Načte /cenik.json přes env.ASSETS.fetch(new URL("/cenik.json", request.url)), stejně jako to už dělá functions/api/_middleware.js.
- Párování: standard = položka s id „doporuceni“, sezona a vetsi = položka se shodným názvem („Sezónní vstup“, „Větší provozovna“).
- Částka je ceny.CZK převedená z textu na číslo. Platí jen celé kladné číslo. Má-li položka pole mesicu, musí sedět s obdobím varianty, jinak by celková cena vyšla špatně. Co neprojde, bere se jako chybějící varianta.
- Funkce vrátí ceník jen s variantami, které cenu mají. Pole cena je na stejném místě a stejného typu (číslo) jako dosud. Když soubor nejde načíst nebo přečíst, dá to najevo a nevyhodí výjimku.
- cenaObjednavky počítá dál stejně, jen z varianty s načtenou cenou. Žádná záložní částka ani uložená kopie nevznikne.
- Přepsat úvodní komentář souboru: částky jsou ve web/cenik.json, tady jsou jen texty a období.

2. /api/ja (functions/api/ja.js)
- Ceník brát z nactiCenik, pro přihlášeného i nepřihlášeného. Klíče odpovědi zůstanou: cenik {mena, varianty}, obdobi, zkusebni_dni, cena_dph.
- Když ceník nejde načíst, vrátí se cenik s prázdným seznamem varianty a stav 200. Výpadek ceníku nesmí nikoho odhlásit ani zastavit přihlášení.

3. OBJEDNÁVKA (functions/api/objednavka.js)
- Neznámá varianta a špatná délka vrací 422 jako dosud.
- Ceník nejde načíst: 503, kod „cenik_nedostupny“, „Ceník se teď nepodařilo načíst, objednávku jsme proto nepřijali. Zkuste to prosím za chvíli.“
- Varianta v ceníku chybí: 409, kod „cenik_bez_varianty“, „Zvolená varianta teď v ceníku není, objednávku jsme proto nepřijali. Vyberte prosím jinou, nebo nám napište.“
- V obou případech se nic neuloží a neodejde žádný e-mail. Text souhlasu, e-maily, limity ani ukládání se nemění.

4. STRÁNKA (web/pneusklad.js, web/texty.js)
- Dvě nové hlášky přidat do HLASKY_SERVERU a do texty.js česky i anglicky (chyba.cenik_nedostupny, chyba.cenik_bez_varianty). Anglicky: „The price list could not be loaded, so we did not accept the order. Please try again shortly.“ a „This plan is not in the price list right now, so we did not accept the order. Please choose another one or write to us.“
- Při otevření Předplatného bez ceníku (z Nastavení, z pruhu i přes window.ukaz) se jednou znovu zeptat přes SimteGen.kdoJsem() a prevezmiCenik. Když to nepomůže, ukázat stávající větu pred.chyba_cenik.
- Když v ceníku chybí Standard, vybrat první dostupnou variantu, aby byla označená ta, která se objedná.
- Opravit komentáře, které jako zdroj částky uvádějí cenik.js nebo obsahují pevnou cenu.

5. MANIFEST (data-manifest.json), jen dva texty
- popis: vypustit „129 Kč měsíčně za firmu.“ i mezeru před ní. Končí „…pro malé a mobilní pneuservisy.“
- aplikace.dlouhy_popis: nahradit větu o ceně doslovným zněním ze zadání. Anglický popis už částku nemá a říká totéž, proto se nemění.
- pravni_vydani ani nic dalšího neměnit.

6. PŘEGENEROVÁNÍ, nic z výstupů needitovat ručně
- python vykresli_seo.py: v bloku SEO ve web/index.html se změní description, og:description a JSON-LD.
- python vykresli_aplikaci.py: změní se play/zaznam.json a play/BEZPECNOST_DAT.md.
- python vykresli_zasady.py: zásady a podmínky se mají vykreslit beze změny. Jakýkoli rozdíl v nich před commitem vysvětlit.

7. TESTY (uat/scenare.json), žádná pevná cena předplatného
- Objednávka Standard: místo 774 kontrolovat „Standard“ a stav nova, v následném výpisu mesice 6, variantu Standard a stav nova.
- Objednávka sezóny: místo 790 kontrolovat „Sezónní vstup“ a stav nova, ve výpisu mesice 6, variantu a stav nova.
- Účet B: zůstane zákaz „Sezónní vstup“, zákaz částky se smaže.
- Úvodní stránka, první krok: meta description v novém znění podle bodu 5.
- /cenik.json: místo 129 kontrolovat „doporuceni“, názvy všech tří variant a zkusebni_dni.
- /api/ja: vypustit 129, 790 a 229, nechat názvy tří variant a zkusebni_dni 30.
- Přidat jeden scénář: /api/ja nese u všech tří variant pole cena (bez hodnoty) a objednávka neznámé varianty vrátí 422. Účet A žádnou další objednávku neposílá, protože tři za 24 hodin už vyčerpá.
- Ceny uskladnění v testech (700, 800, 900) jsou částky zákazníka a zůstanou.

8. DOKUMENTACE
- README, oddíl o ceníku: částky jsou jen ve web/cenik.json, texty variant v cenik.js, párování podle id a názvu, chování při výpadku. Odstavec o pevné ceně v popisu nahradit pravidlem, že popisy částku neobsahují.
- README, Google Play: místo 129, 790 a 229 Kč odkázat na příslušné položky web/cenik.json.
- SPEC.md nahradit touto specifikací. Číslo aktuální stavby napsat do nadpisu i README a ověřit, že text nemluví o jiné.
- play/co_je_noveho.txt: „Cenu předplatného teď aplikace načítá z jednoho ceníku. Evidence pneu, štítky, objednávky i vaše data zůstávají beze změny.“

9. KONTROLY
- Spustit kontrola_manifestu.py, kontrola_jazyku.py, uat_kontrola.py, bezpecnostni_kontrola.py a vizualni_kontrola.py.
- Vyhledat 129, 229, 774 a 790. Cena předplatného smí zůstat jen ve web/cenik.json, v této specifikaci a v ukázkách formátu v komentářích web/simtegen.js a web/index.html.

DATOVÝ MODEL beze změny: žádná nová tabulka, pole, migrace, retence, příjemce ani cookie. objednavky_predplatneho.cena_czk dál ukládá cenu platnou při objednání. Nevzniká nové zpracování údajů, takže ani nové datum účinnosti.

## Soubory
- cenik.js (bez částek, nová funkce nactiCenik; používají ji ja.js a objednavka.js)
- functions/api/ja.js
- functions/api/objednavka.js
- web/pneusklad.js (hlášky, nové načtení ceníku, výběr varianty, komentáře)
- web/texty.js (dvě hlášky česky a anglicky)
- data-manifest.json (popis a aplikace.dlouhy_popis)
- web/index.html (jen blok SEO, generuje vykresli_seo.py)
- play/zaznam.json (generuje vykresli_aplikaci.py)
- play/BEZPECNOST_DAT.md (generuje vykresli_aplikaci.py)
- uat/scenare.json
- play/co_je_noveho.txt
- README.md
- SPEC.md

## Rizika
- Sezónní vstup a Větší provozovna se párují podle názvu. Když se v ceníku přejmenují, zmizí z nabídky a objednat nepůjdou. Špatná cena se ale neukáže a na změnu názvu upozorní test.
- Standard se podle zadání bere z položky „doporuceni“. Kdyby se doporučenou stala jiná varianta se stejným obdobím, ukázala by se její cena pod názvem Standard. Při takové změně ceníku je nutné upravit i cenik.js.
- Kdo má aplikaci otevřenou ve chvíli změny ceny, vidí do nového načtení starou částku, ale server objedná za novou. Tak to funguje i dnes a zadání to neřeší, proto to neměníme. Šlo by to ošetřit samostatnou malou úpravou: stránka pošle zobrazenou částku a server při rozdílu objednávku odmítne.
- Výpadek ceníku a chybějící variantu automatické scénáře neověří, protože v testu nejde ceník odebrat. Je nutné je vyzkoušet ručně podle postupu v ověření.
- Cenu v Google Play nastavuje Play Console nebo vydání, ne tato úprava. Při změně ceny musí sednout i tam.
- Změněný český popis jde Googlu ke kontrole, takže se v obchodě může objevit se zpožděním.

## Jak ověřit
Na telefonu, v prohlížeči (ne v aplikaci z Google Play):
1. Otevřete https://pneusklad.simtegen.com a zapamatujte si cenu na úvodu. Mimo Česko se ukazuje v eurech nebo dolarech, objednávka je vždy v Kč.
2. Přihlaste se jako správce účtu a otevřete Nastavení → Předplatné. Standard na 1 měsíc má stejnou částku jako úvod. Sezónní vstup a Větší provozovna odpovídají web/cenik.json.
3. Na testovacím účtu objednejte Standard na 6 měsíců. Částka v historii je stejná jako „Celkem k úhradě“ před odesláním. Objednávku pak zrušte.

Na místní kopii (změny v ceníku necommitovat):
4. Změňte ve web/cenik.json cenu Standardu a načtěte stránku znovu. Novou částku ukáže úvod, Předplatné i nová objednávka, bez zásahu do jiného souboru.
5. Mějte otevřené Předplatné, přejmenujte v ceníku „Sezónní vstup“ a objednejte ho. Objednávka se odmítne hláškou, že varianta v ceníku není, a v historii nepřibude. Po novém načtení se varianta nenabízí.
6. Mějte otevřené Předplatné, ceník dočasně odstraňte a objednejte. Objeví se hláška, že se ceník nepodařilo načíst. Přihlášení, Dnes i Sklad fungují dál. V angličtině jsou obě hlášky anglicky.

Texty:
7. Ve zdroji úvodní stránky končí popis „…pro malé a mobilní pneuservisy.“ V play/zaznam.json je nová věta o placení bez částky.
8. Zásady a podmínky se proti předchozí verzi nezměnily.

## Akceptační scénáře (CI je spustí proti API)
- Návštěvník bez přihlášení — načte ceník (GET /cenik.json) a údaje aplikace (GET /api/ja) — v obou vidí Standard, Sezónní vstup a Větší provozovnu, v /api/ja má každá varianta cenu a zkušební doba je 30 dní.
- Správce účtu A — objedná Standard na 6 měsíců — objednávka se přijme a ve výpisu má název Standard, 6 měsíců a stav nová.
- Správce účtu A — po zrušení první objednávky objedná Sezónní vstup — ve výpisu vidí název Sezónní vstup, 6 měsíců a stav nová, sezónu na 12 měsíců server odmítne.
- Správce účtu B — pošle objednávku s variantou, která v ceníku není — server ji odmítne a žádná objednávka nevznikne.
- Návštěvník — otevře úvodní stránku — popis stránky končí „pro malé a mobilní pneuservisy.“ bez částky a cena se doplňuje z položky „doporuceni“ v ceníku.
- Účet B — otevře sklad a své objednávky předplatného — neuvidí sady ani objednávky účtu A a objednávku účtu A nezruší.

## Co se při stavbě upřesnilo
- Když se ceník nenačte až při pozdějším obnovení stránky v téže otevřené aplikaci, zůstane na obrazovce už načtená cena. Objednávku server i tak bez ceníku odmítne.
- Při výpadku ceníku dostane objednávka se špatnou délkou hlášku o ceníku (503), ne o délce (422). Délka se kontroluje až u varianty s cenou.
- Právní recenze: z popisu varianty Standard (česky i anglicky) zmizela věta o dokupování kreditu na štítky. Takový kredit se neprodává a podmínky v čl. 3 říkají, že ceny jsou konečné. Ostatní popisy variant zůstaly.
- Persony, návod: „Vítejte v Pneuskladu“ se po přihlášení sám neotevírá, na telefonu zakrýval menu a oznámení. Nabízí ho tlačítko „Zobrazit návod“ na prázdné obrazovce Dnes (dokud ho účet neviděl) a v Nastavení.
- Persony, úvod na telefonu: cena a zkušební doba stojí hned pod hlavní větou, tři přednosti až pod přihlášením. Texty, tablet a notebook beze změny.
- Persony, nová sada: po uložení vede tlačítko „Otevřít sklad“ k hledání. Po Zpět se Dnes, Sklad, Objednávky a Zákazníci načtou znovu.
- Persony, oznámení o změně podmínek: na telefonu stojí v Nové sadě a ve Skladu celé pod obsahem, jinde zůstává nahoře.
- Generátory (bod 6) a kontroly (bod 9) spouští firma po stavbě, při stavbě nebyl příkazový řádek.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._