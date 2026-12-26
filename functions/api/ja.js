import "../../zamek.js";
// GET /api/ja — who am I. The frontend's only window into the session:
// the cookie is HttpOnly, so this is how the page decides which screen
// to show.
//
// It also carries the price list, the trial length and the VAT sentence —
// for a stranger too, because the signed-out screen IS the product's public
// page and has to show what the thing costs. The page therefore holds no
// amount of its own: the amounts come from the one approved price list
// (web/cenik.json, read by nactiCenik in cenik.js). When that list cannot be
// read, the answer carries no plans and is still 200 — a missing price must
// not look like being signed out.

import { json } from "../../spolecne.js";
import { nactiCenik, OBDOBI, CENA_DPH } from "../../cenik.js";
import { ZKUSEBNI_DNI } from "../../predplatne.js";

async function verejne({ env, request }) {
  return {
    cenik: (await nactiCenik(env, request)) || { mena: "Kč", varianty: [] },
    obdobi: OBDOBI,
    zkusebni_dni: ZKUSEBNI_DNI,
    cena_dph: CENA_DPH,
  };
}

export async function onRequestGet(context) {
  const uzivatel = context.data.uzivatel;
  if (!uzivatel) return json({ prihlasen: false, ...(await verejne(context)) });
  // The subscription rides along: the first paint decides on this answer
  // alone whether the app is in read-only mode.
  return json({
    prihlasen: true,
    email: uzivatel.email,
    predplatne: context.data.predplatne,
    ...(await verejne(context)),
  });
}
