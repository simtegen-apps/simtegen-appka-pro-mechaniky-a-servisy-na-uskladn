// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// GET  /api/ai/nastaveni            → is the helper available, on, how many actions are left
// POST /api/ai/nastaveni {zapnuto}  → the customer switches it on or off
// POST /api/ai/nastaveni {poucen: true} → the first-use notice was confirmed
//
// Off until the customer switches it on (owner 29. 11. 2026; in a firm's app
// only its admin may — the template has one account per user, so the
// signed-in account is its own admin).

import { json } from "../../../spolecne.js";
import { potvrdPouceni, prepni, stav } from "../../../ai.js";

export async function onRequestGet(context) {
  if (!context.data.uzivatel) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  return json(await stav(context));
}

export async function onRequestPost(context) {
  if (!context.data.uzivatel) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  let telo;
  try {
    telo = await context.request.json();
  } catch {
    return json({ ok: false, kod: "neplatne" }, 400);
  }
  if (telo && telo.poucen === true) return json(await potvrdPouceni(context));
  if (!telo || typeof telo.zapnuto !== "boolean") return json({ ok: false, kod: "neplatne" }, 400);
  return json(await prepni(context, telo.zapnuto));
}
