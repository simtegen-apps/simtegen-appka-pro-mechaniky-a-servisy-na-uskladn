/* Pomocník AI na stránce produktu — SimteGen.ai.
 *
 * Z modulu AI SimteGenu (NEUPRAVOVAT V PRODUKTU). Stránka ho načte za
 * simtegen.js: <script src="ai.js"></script>.
 *
 *   SimteGen.ai.stav()                  → {dostupne, zapnuto, souhlas, poucen, zbyva, limit, funkce, duvod}
 *   SimteGen.ai.zapni(true|false)       → totéž po změně (zapíná zákazník sám; zapnutí
 *                                         nejdřív ukáže souhlas B0 — {ok: false, kod: "souhlas"}
 *                                         když ho zákazník nepotvrdí)
 *   SimteGen.ai.navrh(pouziti, text)    → {ok, data, zbyva} | {ok: false, kod, zprava}
 *   SimteGen.ai.foto(pouziti, soubor)   → totéž pro funkci s "vstup": "foto" (soubor z <input type=file>)
 *   SimteGen.ai.fotoTlacitko(pouziti, poVysledku) → prvek „Vyfotit“ s nápovědou; poVysledku(v) jako foto()
 *   SimteGen.ai.ukazano(pouziti)        → funkce se zákazníkovi ukázala (jednou za načtení)
 *   SimteGen.ai.vysledek(pouziti, druh) → "prijato" | "upraveno" | "zamitnuto"
 *   SimteGen.ai.stitek(pouziti, data)   → prvek „Návrh od AI. Zkontrolujte ho před uložením. · Nahlásit“
 *
 * Zapnutí je souhlas: pomocník je volitelný doplněk a zapnutím zákazník
 * přijímá doplněk obchodních podmínek (u firem i smlouvy o zpracování) —
 * text B0, schválený právníkem 6. 12. 2026. zapni(true) ho ukáže sám
 * a pošle verzi, kterou zákazník viděl; server bez ní nezapne (kod
 * "souhlas") a bez souhlasu s aktuální verzí nevydá ani návrh — tomu, kdo
 * pomocníka zapnul dřív, se B0 ukáže v navrh() před dalším návrhem.
 *
 * Proč takhle: výsledek AI je NÁVRH. Před prvním návrhem se zákazníkovi
 * jednou ukáže upozornění (text B, schválený právníkem 1. 12. 2026) — co se
 * kam posílá, že nemá vkládat citlivé údaje a že výsledek musí zkontrolovat;
 * server bez potvrzení návrh nevydá (kod "pouceni"), navrh() proto dialog
 * ukáže sám a po potvrzení se zeptá znovu. U návrhu je štítek (text C,
 * AI Act čl. 50) a „Nahlásit“ pošle návrh podpoře (Google Play chce u
 * generovaného obsahu možnost nahlásit nevhodný výstup). Hodnoty z návrhu
 * vkládej VŽDY přes textContent / value, nikdy přes innerHTML — model může
 * vrátit cokoli a schéma hlídá tvar, ne význam.
 *
 * Fotky (právník 6. 12. 2026): před první fotkou jednou upozornění B2 (nefotit
 * lidi, značky, doklady), i když zákazník už potvrdil B. Fotka se v telefonu
 * překreslí do nového JPEG nejvýš 1 600 px — metadata (GPS, čas, telefon)
 * tak telefon neopustí; brána ji očistí a změří znovu. Nikde se neukládá,
 * ani při nahlášení návrhu. Tlačítko a jeho texty dává fotoTlacitko —
 * vlastní tlačítko na fotky nepiš.
 *
 * Bez AI aplikace funguje: když stav() řekne dostupne: false, tlačítko se
 * neukazuje; když navrh() vrátí ok: false, stránka ukáže zprava a nechá
 * zákazníka pokračovat ručně.
 */
(function () {
  "use strict";
  var SG = window.SimteGen || (window.SimteGen = {});

  // Everyone but a Czech reader gets the English half (the same order as
  // simtegen.js: own language, English, Czech). The app's language, not only
  // <html lang>: a browser that translates the page rewrites that one.
  function en() {
    return String(document.documentElement.lang || "").slice(0, 2) === "en"
      || Boolean(SG.jazyk && SG.jazyk() !== "cs");
  }
  function t(cs, anglicky) { return en() ? anglicky : cs; }

  var ZPRAVY = {
    role: ["Pomocníka AI tu může používat jen správce účtu.", "Only the account owner can use the AI assistant."],
    vypnuto: ["Pomocník AI je vypnutý. Zapnete ho v nastavení.", "The AI assistant is off. Turn it on in settings."],
    souhlas: ["Bez souhlasu s doplňkem podmínek pomocník AI nezapneme.", "The AI assistant is not turned on without accepting the addendum to the terms."],
    pouceni: ["Bez potvrzení upozornění pomocník AI nepoužijeme.", "The AI assistant is not used without confirming the notice."],
    pouceni_foto: ["Bez potvrzení upozornění fotku neodešleme.", "The photo is not sent without confirming the notice."],
    neprecteno: ["Ze snímku se nepodařilo nic přečíst. Zkuste ostřejší fotku.", "Nothing could be read from the photo. Try a sharper one."],
    predplatne: ["Pomocník AI je součástí předplatného.", "The AI assistant comes with the subscription."],
    kredit: ["Návrhy AI pro toto období jste vyčerpali. Pokračujte ručně.", "You have used up this period's AI suggestions. Carry on by hand."],
    nedostupne: ["Pomocník AI je teď nedostupný. Pokračujte ručně.", "The AI assistant is not available right now. Carry on by hand."],
    tempo: ["Moc požadavků za sebou. Zkuste to za chvíli.", "Too many requests in a row. Try again in a moment."],
    neplatne: ["Tohle pomocník AI zpracovat neumí.", "The AI assistant cannot process this."],
    ukazka: ["V ukázce se návrhy nenahlašují — jsou to vymyšlená ukázková data.", "Suggestions are not reported in the demo — they are made-up sample data."],
    chyba: ["Návrh se nepovedl. Zkuste to znovu, nebo pokračujte ručně.", "The suggestion failed. Try again or carry on by hand."]
  };

  function zprava(kod) {
    var z = ZPRAVY[kod] || ZPRAVY.chyba;
    return t(z[0], z[1]);
  }

  // Text B — the wording approved on 1. 12. 2026. Change it only with the
  // lawyer's approval (and in the policy generator's texts alongside).
  var POUCENI = {
    nadpis: ["Pomocník AI", "AI assistant"],
    text: ["Text, který sem vložíte, zpracuje umělá inteligence u našeho zpracovatele v EU. Vkládejte pouze " +
           "údaje potřebné pro tento úkon. Nevkládejte citlivé údaje, například zdravotní stav, rodné číslo " +
           "nebo platební údaje. Výsledek vždy před uložením zkontrolujte.",
           "The text you paste here is processed by artificial intelligence at our processor in the EU. Paste " +
           "only the data needed for this task. Do not enter sensitive data such as health information, " +
           "national ID numbers or payment details. Always check the result before saving."],
    ano: ["Rozumím, pokračovat", "I understand, continue"],
    ne: ["Zrušit", "Cancel"]
  };

  // Text B0 — the wording approved on 6. 12. 2026, the version the server
  // stores with the consent (ai.js SOUHLAS_VERZE: change both together, and
  // the text only with the lawyer's approval). The link words open the
  // product's own legal pages, where the AI addenda are (vykresli_zasady.py).
  var SOUHLAS_VERZE = "2026-12-06";
  var SOUHLAS = {
    nadpis: ["Zapnout pomocníka AI", "Turn on the AI assistant"],
    text: [
      ["Pomocník AI je volitelná součást aplikace. Zapnutím přijímáte ",
       { text: "doplněk obchodních podmínek o pomocníkovi AI", href: "podminky.html" },
       " a u firemních účtů i ",
       { text: "doplněk smlouvy o zpracování osobních údajů", href: "zpracovatelska-smlouva.html" },
       ". Obsah, který do pomocníka vložíte, zpracuje Amazon Web Services EMEA SARL v EU, bez uchování a bez " +
       "trénování modelů. Podrobnosti o zpracování údajů najdete v ",
       { text: "zásadách ochrany osobních údajů", href: "zasady.html" },
       ". Pomocníka můžete kdykoli vypnout v nastavení."],
      ["The AI assistant is an optional part of the app. By turning it on, you accept the ",
       { text: "AI assistant addendum to the terms of service", href: "terms.html" },
       " and, for business accounts, the ",
       { text: "addendum to the data processing agreement", href: "data-processing-agreement.html" },
       ". Content you enter into the assistant is processed by Amazon Web Services EMEA SARL in the EU, " +
       "without retention and without training models. Details on how your data is processed are in the ",
       { text: "privacy policy", href: "privacy.html" },
       ". You can turn the assistant off in settings at any time."]
    ],
    ano: ["Souhlasím a zapnout", "I agree, turn it on"],
    ne: ["Zrušit", "Cancel"]
  };

  // Text B2 — before the first photo, approved on 6. 12. 2026 (three
  // paragraphs). Change it only with the lawyer's approval.
  var POUCENI_FOTO = {
    nadpis: ["Fotka a video pro pomocníka AI", "Photos and videos for the AI helper"],
    text: [
      [["Fotku nebo video, které sem nahrajete, zpracuje umělá inteligence u našeho zpracovatele v EU. Z videa " +
        "odešleme jen několik snímků, bez zvuku. Fotky ani videa neukládáme."],
       ["Foťte jen věci a dokumenty potřebné pro tento úkon. Nefoťte lidi, obličeje, poznávací značky ani doklady " +
        "totožnosti. Pokud se na snímek dostane jiný člověk, snímek prosím neodesílejte."],
       ["Nefoťte citlivé údaje, například zdravotní záznamy nebo platební karty. Výsledek vždy před uložením " +
        "zkontrolujte."]],
      [["Photos or videos you upload here are processed by artificial intelligence at our processor in the EU. " +
        "From a video we send only a few frames, without sound. We do not store photos or videos."],
       ["Only photograph items and documents needed for this task. Do not photograph people, faces, licence " +
        "plates or identity documents. If another person ends up in the shot, please do not send it."],
       ["Do not photograph sensitive data, such as medical records or payment cards. Always check the result " +
        "before saving it."]]
    ],
    ano: ["Rozumím", "I understand"],
    ne: ["Zrušit", "Cancel"]
  };
  // The short texts around a photo (approved with B2). "Spotřebuje 1
  // kredit": text E promises the credits are shown before sending — one
  // photo is one frame, one credit.
  var FOTO = {
    tlacitko: ["Vyfotit", "Take a photo"],
    napoveda: ["Foťte jen věci a dokumenty, ne lidi.", "Photograph items and documents only, not people."],
    kredit: ["Spotřebuje 1 kredit.", "Uses 1 credit."],
    posilame: ["Posíláme snímek k přečtení…", "Sending the photo to be read…"],
    nahlaseni: ["Fotku neukládáme, pošleme jen návrh a vaši poznámku.",
                "We do not keep the photo; we send only the suggestion and your note."]
  };
  var MAX_STRANA = 1600;

  function oznam(text) {
    var el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 4000);
  }

  function posli(cesta, telo) {
    var init = { method: telo === undefined ? "GET" : "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" } };
    if (telo !== undefined) init.body = JSON.stringify(telo);
    return fetch(cesta, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (j && j.ok === false && !j.zprava) j.zprava = zprava(j.kod);
        return j;
      });
    }, function () {
      return { ok: false, kod: "nedostupne", zprava: zprava("nedostupne") };
    });
  }

  // Text B as SimteGen.potvrd's dialog (simtegen.js, loaded before this
  // file on every page). Without it there is no way to show the notice, so
  // the answer is no — never a silent yes.
  function pouceni() {
    if (!SG.potvrd) return Promise.resolve(false);
    return SG.potvrd(t(POUCENI.nadpis[0], POUCENI.nadpis[1]),
      { popis: t(POUCENI.text[0], POUCENI.text[1]), ano: t(POUCENI.ano[0], POUCENI.ano[1]),
        ne: t(POUCENI.ne[0], POUCENI.ne[1]) });
  }

  // Text B0 as SimteGen.potvrd's dialog. An older simtegen.js without links
  // in the description gets the same words as plain text; without potvrd at
  // all the answer is no — never a silent yes.
  function souhlas() {
    if (!SG.potvrd) return Promise.resolve(false);
    var popis = t(SOUHLAS.text[0], SOUHLAS.text[1]);
    if (!SG.potvrdOdkazy) {
      popis = popis.map(function (c) { return typeof c === "string" ? c : c.text; }).join("");
    }
    return SG.potvrd(t(SOUHLAS.nadpis[0], SOUHLAS.nadpis[1]),
      { popis: popis, ano: t(SOUHLAS.ano[0], SOUHLAS.ano[1]), ne: t(SOUHLAS.ne[0], SOUHLAS.ne[1]) });
  }

  function pouceniFoto() {
    if (!SG.potvrd) return Promise.resolve(false);
    var popis = t(POUCENI_FOTO.text[0], POUCENI_FOTO.text[1]);
    if (!SG.potvrdOdkazy) popis = popis.map(function (o) { return o.join(""); }).join(" ");
    return SG.potvrd(t(POUCENI_FOTO.nadpis[0], POUCENI_FOTO.nadpis[1]),
      { popis: popis, ano: t(POUCENI_FOTO.ano[0], POUCENI_FOTO.ano[1]), ne: t(POUCENI_FOTO.ne[0], POUCENI_FOTO.ne[1]) });
  }

  // Switching on: B0 first, then the version the customer saw. Switching
  // off asks nothing.
  function zapni(zapnuto) {
    if (!zapnuto) return posli("/api/ai/nastaveni", { zapnuto: false });
    return souhlas().then(function (ano) {
      if (!ano) return { ok: false, kod: "souhlas", zprava: zprava("souhlas") };
      return posli("/api/ai/nastaveni", { zapnuto: true, souhlas: SOUHLAS_VERZE });
    });
  }

  var ukazane = {};

  // Each dialog at most once per suggestion: a server that still refuses
  // after the customer said yes gets its message shown, never a loop.
  function navrh(pouziti, text, uz) {
    return posli("/api/ai/navrh", { pouziti: pouziti, text: String(text || ""), jazyk: en() ? "en" : "cs" })
      .then(function (v) {
        // Switched on before consent B0 existed, or before the addenda
        // changed: accept the current version first, then ask again.
        if (v && v.kod === "souhlas" && !uz.souhlas) {
          uz.souhlas = true;
          return zapni(true).then(function (z) {
            return z && z.ok === false ? z : navrh(pouziti, text, uz);
          });
        }
        if (!v || v.kod !== "pouceni" || uz.pouceni) return v;
        uz.pouceni = true;
        return pouceni().then(function (ano) {
          if (!ano) return { ok: false, kod: "pouceni", zprava: zprava("pouceni") };
          return posli("/api/ai/nastaveni", { poucen: true }).then(function () {
            return navrh(pouziti, text, uz);
          });
        });
      });
  }

  // ── Photos ──────────────────────────────────────────────────────────
  var fotoPouziti = {};

  function nactiPresImg(soubor) {
    return new Promise(function (hotovo, chyba) {
      var url = URL.createObjectURL(soubor);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); hotovo(img); };
      img.onerror = function () { URL.revokeObjectURL(url); chyba(new Error("obrazek")); };
      img.src = url;
    });
  }

  function nactiObrazek(soubor) {
    if (!window.createImageBitmap) return nactiPresImg(soubor);
    return createImageBitmap(soubor, { imageOrientation: "from-image" })
      .catch(function () { return nactiPresImg(soubor); });
  }

  // Redrawn into a NEW JPEG: a canvas holds pixels only, so the original's
  // metadata (GPS, time, phone model) never leave the phone — the promise
  // of text D. The gateway cleans and measures what arrives again.
  function zmensi(soubor) {
    return nactiObrazek(soubor).then(function (obr) {
      var k = Math.min(1, MAX_STRANA / Math.max(obr.width, obr.height));
      var platno = document.createElement("canvas");
      platno.width = Math.max(1, Math.round(obr.width * k));
      platno.height = Math.max(1, Math.round(obr.height * k));
      platno.getContext("2d").drawImage(obr, 0, 0, platno.width, platno.height);
      if (obr.close) obr.close();
      var url = platno.toDataURL("image/jpeg", 0.85);
      var zacatek = "data:image/jpeg;base64,";
      if (url.indexOf(zacatek) !== 0) throw new Error("jpeg");
      return url.slice(zacatek.length);
    });
  }

  // Before a photo leaves the phone: on, consent B0, notice B2 — asked
  // here first, so a photo is never sent only to be refused. The server
  // checks the same (the wall), this keeps the photo home until it may go.
  function pripravFoto() {
    return posli("/api/ai/nastaveni").then(function (s) {
      if (!s || s.dostupne === false) {
        var kod = s && (s.duvod === "role" || s.duvod === "predplatne") ? s.duvod : "nedostupne";
        return { ok: false, kod: kod, zprava: zprava(kod) };
      }
      if (!s.zapnuto) return { ok: false, kod: "vypnuto", zprava: zprava("vypnuto") };
      var dal = s.souhlas ? Promise.resolve(null)
        : zapni(true).then(function (z) { return z && z.ok === false ? z : null; });
      return dal.then(function (stop) {
        if (stop) return stop;
        if (s.poucen_foto) return { ok: true };
        return pouceniFoto().then(function (ano) {
          if (!ano) return { ok: false, kod: "pouceni_foto", zprava: zprava("pouceni_foto") };
          return posli("/api/ai/nastaveni", { poucen_foto: true }).then(function () { return { ok: true }; });
        });
      });
    });
  }

  function foto(pouziti, soubor) {
    fotoPouziti[pouziti] = true;
    if (!soubor) return Promise.resolve({ ok: false, kod: "neplatne", zprava: zprava("neplatne") });
    return pripravFoto().then(function (p) {
      if (!p.ok) return p;
      oznam(t(FOTO.posilame[0], FOTO.posilame[1]));
      return zmensi(soubor).then(function (obrazek) {
        return posli("/api/ai/navrh", { pouziti: pouziti, obrazek: obrazek, jazyk: en() ? "en" : "cs" });
      }, function () {
        return { ok: false, kod: "neplatne", zprava: zprava("neplatne") };
      });
    });
  }

  // The button with its approved texts: "Vyfotit", the hint and the credit
  // it uses — shown before anything is sent (text E).
  function fotoTlacitko(pouziti, poVysledku) {
    var obal = document.createElement("div");
    obal.className = "sg-ai-foto";
    var vstup = document.createElement("input");
    vstup.type = "file";
    vstup.accept = "image/*";
    vstup.setAttribute("capture", "environment");
    vstup.hidden = true;
    var tlacitko = document.createElement("button");
    tlacitko.type = "button";
    tlacitko.className = "tlacitko vedlejsi";
    tlacitko.textContent = t(FOTO.tlacitko[0], FOTO.tlacitko[1]);
    var napoveda = document.createElement("p");
    napoveda.className = "popisek";
    napoveda.textContent = t(FOTO.napoveda[0], FOTO.napoveda[1]) + " " + t(FOTO.kredit[0], FOTO.kredit[1]);
    tlacitko.addEventListener("click", function () { vstup.click(); });
    vstup.addEventListener("change", function () {
      var soubor = vstup.files && vstup.files[0];
      vstup.value = "";
      if (!soubor) return;
      tlacitko.disabled = true;
      foto(pouziti, soubor).then(function (v) {
        tlacitko.disabled = false;
        if (!v || !v.ok) oznam((v && v.zprava) || zprava("chyba"));
        if (poVysledku) poVysledku(v);
      });
    });
    obal.appendChild(tlacitko);
    obal.appendChild(vstup);
    obal.appendChild(napoveda);
    return obal;
  }

  function nahlasit(pouziti, data, tlacitko) {
    var uvod = fotoPouziti[pouziti] ? t(FOTO.nahlaseni[0], FOTO.nahlaseni[1])
      : t("Návrh pošleme podpoře, aby ho prověřila.", "We will send the suggestion to support for review.");
    var zeptej = SG.zeptej ? SG.zeptej(t("Nahlásit návrh od AI", "Report the AI suggestion"),
      { popis: uvod + " " + t("Co je na něm špatně? (nepovinné)", "What is wrong with it? (optional)"),
        popisek: t("Poznámka", "Note"), ano: t("Nahlásit", "Report"), ne: t("Zrušit", "Cancel") })
      : Promise.resolve("");
    return zeptej.then(function (poznamka) {
      if (poznamka === null || poznamka === false) return null;
      if (tlacitko) tlacitko.disabled = true;
      return posli("/api/ai/nahlasit", { pouziti: pouziti, navrh: data, poznamka: poznamka || "" }).then(function (v) {
        if (v && v.ok) {
          oznam(t("Děkujeme, návrh jsme označili a podíváme se na něj.",
                  "Thank you, we have flagged the suggestion and will review it."));
        } else {
          if (tlacitko) tlacitko.disabled = false;
          oznam((v && v.zprava) || zprava("chyba"));
        }
        return v;
      });
    });
  }

  SG.ai = {
    stav: function () { return posli("/api/ai/nastaveni"); },
    zapni: function (zapnuto) { return zapni(!!zapnuto); },
    navrh: function (pouziti, text) { return navrh(pouziti, text, {}); },
    foto: foto,
    fotoTlacitko: fotoTlacitko,
    ukazano: function (pouziti) {
      if (ukazane[pouziti]) return Promise.resolve({ ok: true });
      ukazane[pouziti] = true;
      return posli("/api/ai/mereni", { pouziti: pouziti, druh: "videli" });
    },
    vysledek: function (pouziti, druh) { return posli("/api/ai/mereni", { pouziti: pouziti, druh: druh }); },
    zprava: zprava,
    // Text C: the label next to every suggestion, with "Nahlásit".
    stitek: function (pouziti, data) {
      var s = document.createElement("span");
      s.className = "sg-ai-stitek";
      s.appendChild(document.createTextNode(t("Návrh od AI. Zkontrolujte ho před uložením. ",
                                              "AI suggestion. Check it before saving. ")));
      var b = document.createElement("button");
      b.type = "button";
      b.className = "odkaz";
      b.textContent = t("Nahlásit", "Report");
      b.addEventListener("click", function () { nahlasit(pouziti, data, b); });
      s.appendChild(b);
      return s;
    }
  };
})();
