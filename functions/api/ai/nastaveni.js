import "../../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// GET  /api/ai/nastaveni            → is the helper available, on, how many actions are left
// POST /api/ai/nastaveni {zapnuto, souhlas} → the customer switches it on or off;
//      on needs souhlas = the version of text B0 the page showed (ai.js
//      SOUHLAS_VERZE) unless the account accepted it before — else 409 "souhlas"
// POST /api/ai/nastaveni {poucen: true} → the first-use notice was confirmed
// POST /api/ai/nastaveni {poucen_foto: true} → the notice before the first photo (text B2)
//
// Off until the customer switches it on (owner 29. 11. 2026; in a firm's app
// only its admin may — the template has one account per user, so the
// signed-in account is its own admin).

import { uzivatelSablony } from "../../../d1_hranice.js";
import { json } from "../../../spolecne.js";
import { potvrdPouceni, prepni, stav } from "../../../ai.js";

export async function onRequestGet(context) {
  if (!uzivatelSablony(context)) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  return json(await stav(context));
}

export async function onRequestPost(context) {
  if (!uzivatelSablony(context)) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  let telo;
  try {
    telo = await context.request.json();
  } catch {
    return json({ ok: false, kod: "neplatne" }, 400);
  }
  if (telo && telo.poucen === true) return json(await potvrdPouceni(context));
  if (telo && telo.poucen_foto === true) return json(await potvrdPouceni(context, true));
  if (!telo || typeof telo.zapnuto !== "boolean") return json({ ok: false, kod: "neplatne" }, 400);
  const v = await prepni(context, telo.zapnuto, telo.souhlas);
  return json(v, v.ok === false ? 409 : 200);
}
