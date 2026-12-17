import "../../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai/navrh {pouziti, text, jazyk} → {ok, data, zbyva} | {ok: false, kod}
// POST /api/ai/navrh {pouziti, obrazek, jazyk} — a photo use (SimteGen.ai.foto);
//      the photo passes through memory to the gateway, never stored
// One AI suggestion for the signed-in account (ai.js decides whether it may).
// The answer is DATA shaped by the use's schema; the page shows it as a
// suggestion the customer confirms, always as text, never as HTML.

import { uzivatelSablony } from "../../../d1_hranice.js";
import { json } from "../../../spolecne.js";
import { navrh } from "../../../ai.js";

export async function onRequestPost(context) {
  if (!uzivatelSablony(context)) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  let telo;
  try {
    telo = await context.request.json();
  } catch {
    return json({ ok: false, kod: "neplatne" }, 400);
  }
  const v = await navrh(context, telo && telo.pouziti, telo && telo.text, telo && telo.jazyk, telo && telo.obrazek);
  const status = v.ok ? 200 : { neplatne: 400, neznama_funkce: 404, role: 403, vypnuto: 409, souhlas: 409, pouceni: 409, pouceni_foto: 409, neprecteno: 422, predplatne: 402, kredit: 429,
    tempo: 429, nedostupne: 503 }[v.kod] || 502;
  return json(v, status);
}
