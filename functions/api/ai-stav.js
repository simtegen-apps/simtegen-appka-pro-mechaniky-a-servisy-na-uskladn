import "../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai-stav — the mini PC's hourly signed order to the AI gateway
// (caps, regulation, evaluation cases), passed through unchanged; the
// gateway's numbers come back the same way. The gateway has no public
// address, so one AI product carries the order. The signature is checked by
// the gateway only (its public half lives there, not in products), so an
// unsigned or replayed order gets a refusal and no numbers.
//
// Why limits HERE (build 23 review, 4. 12. 2026): without a login every
// request used to cost a Worker call, a gateway call and an RSA check, with
// no limit at all. Pneusklad fenced it in its own middleware, but every AI
// product carries this file, so the fence belongs to the module:
//   - each request counts against its address (IPv6 by /48, ochrana.vLimitu,
//     atomic in D1 — an in-memory counter is bypassed by a new connection):
//     a script spends its own address's budget, not the mini PC's;
//   - the product-wide cap counts only orders the gateway ACCEPTED (2xx): a
//     forged order from many addresses never fills it, so nobody can stop
//     the mini PC's hourly order. It only matters if the signing key leaks;
//   - an obviously wrong body (not the order's shape, or a time far from
//     now) stops here, before the gateway: the shape and the time window
//     are public anyway, only the signature is secret.
// The mini PC sends one order an hour (ai_brana.obnov) plus a manual
// `--ai` now and then — the limits leave room for both. Own counter names
// (ai_relay_*), so a product that fenced the relay itself (Pneusklad,
// build 23) keeps its own counts and the two do not add up.

import { adresaKlienta, vLimitu } from "../../ochrana.js";

const BRANA = "https://ai-brana.interni";
// The order may carry a few evaluation cases (the gateway caps them).
const MAX_B = 60000;
const ZA_HODINU_ADRESA = 10;
const ZA_DEN_ADRESA = 60;
const PRIJATO_ZA_HODINU = 20;
const PRIJATO_ZA_DEN = 120;
// Twice the gateway's own window (POKYN_STARI_S = 900): a clock a little
// off never loses an order here; the gateway still decides.
const CAS_OKNO_S = 1800;

function odpoved(telo, status, hlavicky = {}) {
  return new Response(telo, { status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...hlavicky } });
}

// Shape and time only — the gateway checks the signature.
export function vypadaJakoPokyn(text, nyni = Math.floor(Date.now() / 1000)) {
  let t;
  try { t = JSON.parse(text); } catch { return false; }
  if (!t || typeof t.zprava !== "string" || typeof t.podpis !== "string" || !t.podpis) return false;
  let z;
  try { z = JSON.parse(t.zprava); } catch { return false; }
  return Boolean(z) && z.ucel === "simtegen-ai-pokyn" && Number.isInteger(z.cas)
    && Math.abs(nyni - z.cas) <= CAS_OKNO_S;
}

async function prijatych(env, druh, oknoS) {
  const okno = Math.floor(Date.now() / 1000 / oknoS);
  const r = await env.DB.prepare("SELECT pocet FROM limity WHERE druh = ? AND klic = 'vse' AND okno = ?")
    .bind(druh, okno).first();
  return r ? Number(r.pocet) : 0;
}

async function zapisPrijaty(env, druh, oknoS) {
  const okno = Math.floor(Date.now() / 1000 / oknoS);
  await env.DB.prepare(
    "INSERT INTO limity (druh, klic, okno, pocet, vyprsi) VALUES (?, 'vse', ?, 1, ?) " +
    "ON CONFLICT(druh, klic, okno) DO UPDATE SET pocet = pocet + 1",
  ).bind(druh, okno, (okno + 1) * oknoS).run();
}

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env.AI_BRANA) return odpoved("{}", 404);
  // Refused by the header before the body is read.
  if (Number(request.headers.get("Content-Length") || 0) > MAX_B) return odpoved("{}", 413);
  const moc = () => odpoved("{}", 429, { "Retry-After": "3600" });
  const adresa = adresaKlienta(request, env);
  if (!(await vLimitu(env, "ai_relay_ip", adresa, ZA_HODINU_ADRESA, 3600))
      || !(await vLimitu(env, "ai_relay_ip_den", adresa, ZA_DEN_ADRESA, 86400))) {
    return moc();
  }
  try {
    if ((await prijatych(env, "ai_relay_prijato", 3600)) >= PRIJATO_ZA_HODINU
        || (await prijatych(env, "ai_relay_prijato_den", 86400)) >= PRIJATO_ZA_DEN) {
      return moc();
    }
  } catch {
    return moc(); // a cap we cannot read is a cap we cannot keep (like vLimitu)
  }
  const telo = await request.text();
  if (telo.length > MAX_B) return odpoved("{}", 413);
  if (!vypadaJakoPokyn(telo)) return odpoved(JSON.stringify({ ok: false, kod: "podpis" }), 403);
  const r = await env.AI_BRANA.fetch(`${BRANA}/stav`, { method: "POST", body: telo,
    headers: { "content-type": "application/json" } });
  if (r.ok) {
    try {
      await zapisPrijaty(env, "ai_relay_prijato", 3600);
      await zapisPrijaty(env, "ai_relay_prijato_den", 86400);
    } catch {
      // The gateway accepted the order; a counter we failed to write must
      // not turn that into a refusal.
    }
  }
  return odpoved(await r.text(), r.status);
}
