/* Pomocník AI na stránce produktu — SimteGen.ai.
 *
 * Z modulu AI SimteGenu (NEUPRAVOVAT V PRODUKTU). Stránka ho načte za
 * simtegen.js: <script src="ai.js"></script>.
 *
 *   SimteGen.ai.stav()                  → {dostupne, zapnuto, poucen, zbyva, limit, funkce, duvod}
 *   SimteGen.ai.zapni(true|false)       → totéž po změně (zapíná zákazník sám)
 *   SimteGen.ai.navrh(pouziti, text)    → {ok, data, zbyva} | {ok: false, kod, zprava}
 *   SimteGen.ai.ukazano(pouziti)        → funkce se zákazníkovi ukázala (jednou za načtení)
 *   SimteGen.ai.vysledek(pouziti, druh) → "prijato" | "upraveno" | "zamitnuto"
 *   SimteGen.ai.stitek(pouziti, data)   → prvek „Návrh od AI. Zkontrolujte ho před uložením. · Nahlásit“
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
 * Bez AI aplikace funguje: když stav() řekne dostupne: false, tlačítko se
 * neukazuje; když navrh() vrátí ok: false, stránka ukáže zprava a nechá
 * zákazníka pokračovat ručně.
 */
(function () {
  "use strict";
  var SG = window.SimteGen || (window.SimteGen = {});

  function en() {
    return String(document.documentElement.lang || "").slice(0, 2) === "en";
  }
  function t(cs, anglicky) { return en() ? anglicky : cs; }

  var ZPRAVY = {
    role: ["Pomocníka AI tu může používat jen správce účtu.", "Only the account owner can use the AI assistant."],
    vypnuto: ["Pomocník AI je vypnutý. Zapnete ho v nastavení.", "The AI assistant is off. Turn it on in settings."],
    pouceni: ["Bez potvrzení upozornění pomocník AI nepoužijeme.", "The AI assistant is not used without confirming the notice."],
    predplatne: ["Pomocník AI je součástí předplatného.", "The AI assistant comes with the subscription."],
    kredit: ["Návrhy AI pro toto období jste vyčerpali. Pokračujte ručně.", "You have used up this period's AI suggestions. Carry on by hand."],
    nedostupne: ["Pomocník AI je teď nedostupný. Pokračujte ručně.", "The AI assistant is not available right now. Carry on by hand."],
    tempo: ["Moc požadavků za sebou. Zkuste to za chvíli.", "Too many requests in a row. Try again in a moment."],
    neplatne: ["Tohle pomocník AI zpracovat neumí.", "The AI assistant cannot process this."],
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

  var ukazane = {};

  function navrh(pouziti, text, opakovani) {
    return posli("/api/ai/navrh", { pouziti: pouziti, text: String(text || ""), jazyk: en() ? "en" : "cs" })
      .then(function (v) {
        if (!v || v.kod !== "pouceni" || opakovani) return v;
        return pouceni().then(function (ano) {
          if (!ano) return { ok: false, kod: "pouceni", zprava: zprava("pouceni") };
          return posli("/api/ai/nastaveni", { poucen: true }).then(function () {
            return navrh(pouziti, text, true);
          });
        });
      });
  }

  function nahlasit(pouziti, data, tlacitko) {
    var zeptej = SG.zeptej ? SG.zeptej(t("Nahlásit návrh od AI", "Report the AI suggestion"),
      { popis: t("Návrh pošleme podpoře, aby ho prověřila. Co je na něm špatně? (nepovinné)",
                 "We will send the suggestion to support for review. What is wrong with it? (optional)"),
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
    zapni: function (zapnuto) { return posli("/api/ai/nastaveni", { zapnuto: !!zapnuto }); },
    navrh: function (pouziti, text) { return navrh(pouziti, text, false); },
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
