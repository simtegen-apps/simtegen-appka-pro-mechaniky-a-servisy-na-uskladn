import "../../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai/nahlasit {pouziti, navrh, poznamka?} — the customer reports an
// AI suggestion. It becomes an ordinary report (ai.js nahlasit): stored,
// mirrored encrypted, answered by support like any other. Google Play wants
// a way to report generated content; the policy keeps it 12 months.

import { uzivatelSablony } from "../../../d1_hranice.js";
import { json } from "../../../spolecne.js";
import { nahlasit } from "../../../ai.js";

export async function onRequestPost(context) {
  if (!uzivatelSablony(context)) return json({ chyba: "Nejste přihlášeni.", kod: "neprihlasen" }, 401);
  let telo;
  try {
    telo = await context.request.json();
  } catch {
    return json({ ok: false, kod: "neplatne" }, 400);
  }
  const v = await nahlasit(context, telo && telo.pouziti, telo && telo.navrh, telo && telo.poznamka);
  const status = v.ok ? 200 : ({ tempo: 429, ukazka: 403 }[v.kod] || 400);
  return json(v, status, v.kod === "tempo" ? { "Retry-After": "3600" } : {});
}
