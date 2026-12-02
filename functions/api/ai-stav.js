// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai-stav — the mini PC's hourly signed order to the AI gateway
// (caps, regulation), passed through unchanged; the gateway's numbers come
// back the same way. The gateway has no public address, so one AI product
// carries the order. Nothing is checked here on purpose: the gateway
// verifies the mini PC's signature, and an unsigned or replayed order gets
// a refusal and no numbers. This relay sees only numbers either way.

const BRANA = "https://ai-brana.interni";
// The order may carry a few evaluation cases (the gateway caps them).
const MAX_B = 60000;

export async function onRequestPost(context) {
  const { env, request } = context;
  if (!env.AI_BRANA) return new Response("{}", { status: 404, headers: { "content-type": "application/json" } });
  const telo = await request.text();
  if (telo.length > MAX_B) return new Response("{}", { status: 413, headers: { "content-type": "application/json" } });
  const odpoved = await env.AI_BRANA.fetch(`${BRANA}/stav`, { method: "POST", body: telo,
    headers: { "content-type": "application/json" } });
  return new Response(await odpoved.text(), { status: odpoved.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
