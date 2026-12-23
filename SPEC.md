# Specifikace — build 35

Údržba textů bez nové funkce. Anglický název v Google Play bude „Pneusklad: Tyre Storage“. Souhlas spotřebitele u objednávky (česky i anglicky) a potvrzovací e-mail dostanou přesné znění od advokáta. Odkaz na § 1837 písm. l) zmizí ze všech souborů, které patří produktu, včetně komentářů. Anglický překlad účelu u Resend (ucel_en) už v manifestu je a odpovídá celému českému poli, takže se jen ověří.

## Placená hodnota (proč přijde druhý nákup)
Beze změny: servis platí 129 Kč měsíčně za přehled, čí kola kde leží, za štítky a za přípravu kol na zítřek, a předplatné obnovuje, dokud kola skladuje. Tato úprava dává objednávce spotřebitele znění souhlasu od advokáta, které odpovídá platným podmínkám.

## Design (obrazovky, navigace, stavy)
BARVA PRODUKTU: beze změny #c2410c (pálená oranžová: pryž a výstražné štítky v dílně), v tmavém režimu #f07a45. Podle dosavadní specifikace má na papíře #f6f4ef kontrast asi 4,7:1. Soubory web/styl.css, web/produkt.css a DESIGN.md se v rámci zadání nemění.

DOTČENÁ OBRAZOVKA: jediná, Předplatné (typ přehled).
- Mění se jen věta u zaškrtávátka #pred-souhlas. Dál se ukáže až po zaškrtnutí „Objednávám jako spotřebitel (ne na firmu)“, je samostatná a není předem zaškrtnutá.
- Hlavní akce zůstává „Objednávka zavazující k platbě“.
- V aplikaci z Google Play zůstává celá karta skrytá (data-objednavka).
- Znění je o něco delší než dosud. Popisek .volba se zalomí do více řádků, písmo se nezmenšuje a text se nekrátí.

OSTATNÍ OBRAZOVKY beze změny:
- Přehledy: Dnes, Sklad, Zákazníci, Zákazník, Sada, Objednávky, Příprava kol, Sezónní přehled, Tým, Účet a data, Nastavení.
- Formuláře: Nová sada, Nová objednávka, Převést seznam.
- Úvod s cenou, přihlášením a ukázkou.
Zákazník nic nekreslí, takže obrazovka typu nástroj nevzniká.

NAVIGACE beze změny: Dnes · Sklad · Objednávky · Nastavení.

ROZLOŽENÍ obrazovky Předplatné beze změny: na telefonu jeden sloupec s hlavní akcí dole, na tabletu a notebooku stav účtu vlevo (s5) a objednávka vpravo (s7).

STAVY beze změny:
- načítání: #pred-kostra;
- chyba: „Stav předplatného se nepodařilo načíst.“ a „Zkusit znovu“;
- prázdno: žádné objednávky v historii;
- úspěch: potvrzení s číslem objednávky.

## Plán
1. MANIFEST (data-manifest.json)
- aplikace.en.nazev: „Pneusklad: tyre storage“ → „Pneusklad: Tyre Storage“ (23 znaků, limit je 30).
- Resend ucel_en už existuje a překládá všechny části pole ucel: přihlašovací odkaz, seznam přípravy, objednávku a její potvrzení, konec zkušebního i předplaceného období, odpovědi na hlášení a potvrzení odstoupení. Ponechat beze změny.
- Pole pravni_vydani ručně neměnit.

2. SOUHLAS NA OBRAZOVCE
- web/index.html, <span data-t="pred.souhlas">: opsat české znění ze zadání doslova a na jeden řádek, aby šlo porovnat přesně.
- web/texty.js, klíč pred.souhlas: v cs tentýž český text, v en anglický text ze zadání doslova.
- web/index.html, komentář nad zaškrtávátkem: místo § 1837 písm. l) uvést výslovnou žádost podle § 1824a odst. 3 a poučení podle § 1837 písm. a). Důvod samostatného zaškrtnutí zůstane.

3. E-MAIL (functions/api/objednavka.js)
- Ve větvi „spotřebitel a souhlas“ nahradit text doslovným zněním ze zadání.
- Větev bez souhlasu, e-mail provozovateli, ukládání i ceny neměnit.
- Dva komentáře v hlavičce souboru (§ 1837 l) opravit na § 1824a odst. 3 a § 1837 písm. a).

4. ZBYLÉ KOMENTÁŘE PRODUKTU
- web/pneusklad.js (nad obsluhou #pred-spotrebitel): stejná oprava komentáře.
- db/migrace/0007_objednavky_predplatneho.sql: opravit jen komentář v hlavičce, SQL se nezmění ani o znak. Migrace už proběhla, wrangler ji podle názvu znovu nespustí a schválení majitele nepotřebuje.

5. PŘEGENEROVÁNÍ (nic z výstupů needitovat ručně)
- Spustit python vykresli_zasady.py, pak python vykresli_aplikaci.py.
- Očekávaný věcný rozdíl: play/zaznam.json (anglický název). Právní stránky by se měly vykreslit stejně, protože ucel_en už obsahují. Jiný rozdíl před commitem vysvětlit.

6. TESTY A DOKUMENTACE
- uat/scenare.json: přidat scénáře podle akceptace, stávající neměnit.
- play/co_je_noveho.txt: „Anglický název aplikace v obchodě je nově Pneusklad: Tyre Storage. Evidence pneu, štítky, objednávky i vaše data zůstávají beze změny.“ O objednávce na fakturu se tu nepíše, protože text jde do Google Play.
- SPEC.md: nahradit touto specifikací s číslem aktuální stavby. README.md: krátký oddíl o znění souhlasu se stejným číslem.

7. KONTROLY
- Spustit kontrola_manifestu.py, kontrola_jazyku.py, uat_kontrola.py a vizualni_kontrola.py.
- Vyhledat „1837“ v celém repozitáři. Písmeno l smí zůstat jen v souborech vyjmenovaných ve „vynecháno“.

DATOVÝ MODEL beze změny: žádná nová tabulka, pole, retence, příjemce ani cookie. Tabulka objednavky_predplatneho dál ukládá spotrebitel, souhlas_zahajeni a souhlas_cas. Nevzniká nové zpracování, takže se neurčuje ani nové datum účinnosti.

## Soubory
- data-manifest.json (aplikace.en.nazev)
- web/index.html (text souhlasu a komentář)
- web/texty.js (pred.souhlas česky a anglicky)
- functions/api/objednavka.js (text e-mailu a dva komentáře)
- web/pneusklad.js (jen komentář)
- db/migrace/0007_objednavky_predplatneho.sql (jen komentář)
- play/zaznam.json (generuje vykresli_aplikaci.py)
- uat/scenare.json (nové scénáře)
- play/co_je_noveho.txt
- SPEC.md
- README.md

## Rizika
- Zadání chce, aby odkaz na písm. l) nezůstal nikde. V produktu to splníme, ale zůstane v archivu podmínek 2.1 a v souborech šablony a v .github (viz „vynecháno“). Ty stavba měnit nemá.
- Právní text se nesmí přeformulovat, zkrátit ani „opravit“. Hlídá to scénář s přesným zněním. Znění na obrazovce a v e-mailu se liší záměrně, tak je napsal advokát.
- Dřívější objednávky mají uložený jen příznak a čas souhlasu, ne jeho znění. Nové znění platí pro objednávky po nasazení. Které znění zákazník viděl, dokládá historie repozitáře a potvrzovací e-mail.
- Potvrzovací e-mail je jen česky i pro zákazníka s anglickou aplikací, stejně jako dosud. Zadání anglické znění e-mailu neobsahuje, proto ho nedoplňujeme.
- Změna anglického názvu v obchodě jde Googlu ke kontrole, takže se v Google Play může objevit se zpožděním.

## Jak ověřit
1. Na telefonu otevřete https://pneusklad.simtegen.com v prohlížeči (ne v aplikaci z Google Play) a přihlaste se jako správce účtu.
2. Otevřete Nastavení → Předplatné a zaškrtněte „Objednávám jako spotřebitel (ne na firmu)“. Objeví se nezaškrtnutý souhlas začínající „Výslovně žádám, aby placená služba začala…“ a končící „(§ 1837 písm. a) občanského zákoníku)“. Porovnejte ho se zněním od advokáta.
3. V Účtu přepněte jazyk na angličtinu. Tentýž souhlas začíná „I expressly request…“ a končí „(Section 1837(a) of the Czech Civil Code)“.
4. Na testovacím účtu odešlete objednávku jako spotřebitel se souhlasem. Potvrzovací e-mail obsahuje nové znění s § 1824a odst. 3 a § 1837 písm. a). Objednávku pak zrušte.
5. Text na telefonu nepřetéká a tlačítko „Objednávka zavazující k platbě“ jde stisknout.
6. V play/zaznam.json je anglický název „Pneusklad: Tyre Storage“, po vydání totéž v anglickém záznamu v Google Play.
7. Hledání „1837“ v repozitáři ukáže písmeno l jen v souborech vyjmenovaných ve „vynecháno“.

## Akceptační scénáře (CI je spustí proti API)
- Návštěvník — otevře stránku aplikace (GET /) — v kódu objednávky je přesné české znění souhlasu od advokáta s § 1837 písm. a) a nikde „§ 1837 písm. l)“.
- Zákazník s českou nebo anglickou aplikací — načte texty (GET /texty.js) — obsahují přesné české i anglické znění souhlasu a neobsahují „písm. l)“ ani „1837(l)“.
- Správce účtu A — odešle objednávku předplatného jako spotřebitel se souhlasem — objednávka se přijme a v GET /api/objednavka má spotrebitel 1 a souhlas_zahajeni 1.
- Správce účtu A — zruší tuto objednávku a objedná znovu jako spotřebitel bez souhlasu — objednávka se přijme se souhlas_zahajeni 0, souhlas tedy zůstává dobrovolný.
- Účet B — otevře své objednávky předplatného a zkusí zrušit objednávku účtu A — objednávku A nevidí a zrušení vrátí 404.
- Mechanik účtu A — založí sadu pneu — vidí ji ve skladu s přiděleným kódem a účet B neuvidí sady účtu A.

## Co se při stavbě oproti specifikaci změnilo
- Resend `ucel_en`: specifikace uvádí, že v manifestu už je. V repozitáři při stavbě nebyl a anglické zásady i zpracovatelská smlouva popisovaly Resend česky s dovětkem „(in Czech)“. Podle zadání majitele je doplněný. Po přegenerování se proto kromě `play/zaznam.json` změní i `web/privacy.html` a `web/data-processing-agreement.html` v řádku Resend.
- Právní recenze: entita `upominky` dostala v manifestu anglický popis (`en`). Anglické zásady dosud neuváděly, že se u účtu ukládá odpověď na žádost o hodnocení v Google Play (ohodnotit, nebo později). České znění ani ukládaná data se nemění, po přegenerování se změní tento řádek ve `web/privacy.html`.
- Akceptační scénář bez souhlasu objednává účet B, ne znovu účet A. Provozovna smí za 24 hodin poslat nejvýš tři objednávky a účet A je se stávajícími scénáři vyčerpá. Ověřuje se totéž: objednávka spotřebitele bez souhlasu se přijme.
- Šestý scénář (sada účtu A a účet B) nepřibyl, protože ho už ověřuje „Uskladnění sady a její dohledání ve skladu“.
- „Vynecháno“ (na seznam odkazuje bod 7 plánu a ověření): odkaz na písmeno l) zůstává jen v komentáři šablony (`vykresli_zasady.py`), ve dvou komentářích `.github/nastroje/platba.py` a v komentáři migrace `db/migrace/0007_objednavky_predplatneho.sql`; ani jeden soubor stavba měnit nesmí. Migraci z bodu 4 plánu vrátila automatická kontrola: na produkci už proběhla, proto zůstává v původní podobě. Nová migrace nevznikla, databáze se nemění. Archiv podmínek je dnes ve verzi 2.7 a písmeno l) už neobsahuje, výjimka pro verzi 2.1 z Rizik proto odpadla. Dále ho jako popis úkolu zmiňuje tato specifikace a jako zakázaný text `uat/scenare.json`.
- Kontroly z bodu 7 a generátory spouští firma po stavbě, při stavbě nebyl příkazový řádek.

_Schvaluje se přes ARGA (simtegen_approve_spec) nebo na mini PC._