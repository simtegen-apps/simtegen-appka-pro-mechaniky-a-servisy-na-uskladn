import "../../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai/mereni {pouziti, druh} — was the feature shown, and was its
// suggestion accepted as is, edited or turned down. Counts per account and
// use, no text: the monthly review compares them with active accounts
// (seen / tried / accepted) before it ever proposes changing a feature.

import { uzivatelSablony } from "../../../d1_hranice.js";
import { json } from "../../../spolecne.js";
import { mereni } from "../../../ai.js";

export async function onRequestPost(context) {
  if (!uzivatelSablony(context)) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  let telo;
  try {
    telo = await context.request.json();
  } catch {
    return json({ ok: false }, 400);
  }
  const ok = await mereni(context, telo && telo.pouziti, telo && telo.druh);
  return json({ ok }, ok ? 200 : 400);
}
