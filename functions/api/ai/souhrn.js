import "../../../zamek.js";
// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// POST /api/ai/souhrn — how each AI feature is used, for the firm's monthly
// review: active accounts over 30 days, and per feature how many of them it
// was shown to, how many tried it, how many accepted, edited, turned down or
// reported a suggestion. Distinct accounts and plain counts only.
//
// Why a signed endpoint of the module and not the Metriky workflow: the
// workflow's code lives in the product's .github, which never changes after
// the product's birth; this file arrives with the module and is refreshed by
// every build. Same rules as /api/provoz (template):
//   - aggregate integers only: no account, no id, no text, no time of any
//     single event; the firm's own accounts (@ukazka.invalid) left out;
//   - signed by the key that lives only on the firm's machine (KLIC_ODPOVEDI,
//     public half in schranka_klic.js), the signed text names its purpose
//     (ai-souhrn), this product and a time valid two minutes;
//   - it reads, never writes.
// Same text is built by SimteGen's ai_brana.zprava_souhrnu().

import * as klice from "../../../schranka_klic.js";
import { tedSablony } from "../../../d1_hranice.js";
import { json } from "../../../spolecne.js";
import { zacatekMesice } from "../../../ai.js";

const PLATNOST_S = 120;
const BUDOUCNOST_S = 30;
const OKNO_S = 30 * 86400;
const FIRMA = "%@ukazka.invalid";
const DRUHY = ["videli", "zkusili", "prijato", "upraveno", "zamitnuto", "nahlaseno"];

function bajty(base64) {
  const s = atob(base64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function zprava({ repo, cas }) {
  return new TextEncoder().encode(`ai-souhrn\nrepo=${repo}\ncas=${cas}`);
}

async function podpisSedi(telo) {
  try {
    const klic = await crypto.subtle.importKey(
      "jwk", klice.KLIC_ODPOVEDI, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"],
    );
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", klic, bajty(telo.podpis), zprava(telo));
  } catch {
    return false;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!klice.KLIC_ODPOVEDI || !env.GITHUB_REPO) return json({ chyba: "Souhrn tu není zapnutý." }, 404);
  let telo;
  try {
    telo = await request.json();
  } catch {
    return json({ chyba: "Neplatný požadavek." }, 400);
  }
  const { repo, cas, podpis } = telo || {};
  if (typeof repo !== "string" || !Number.isInteger(cas) || typeof podpis !== "string") {
    return json({ chyba: "Neplatný požadavek." }, 400);
  }
  if (repo.toLowerCase() !== String(env.GITHUB_REPO).toLowerCase()) return json({ chyba: "Požadavek patří jinému produktu." }, 403);
  const t = tedSablony();
  if (t - cas > PLATNOST_S || cas - t > BUDOUCNOST_S) return json({ chyba: "Podpis je mimo čas." }, 403);
  if (!(await podpisSedi(telo))) return json({ chyba: "Podpis nesedí." }, 403);

  // An account is active while its sliding session lives (it is renewed on
  // use and lasts 30 days) — the same window as the counts below.
  // mimo-uzivatele: one number over all accounts for the firm's review — no row leaves
  const aktivni = await env.DB.prepare(
    "SELECT COUNT(DISTINCT r.uzivatel_id) AS n FROM relace r JOIN uzivatele u ON u.id = r.uzivatel_id " +
    "WHERE r.expirace > ? AND u.email NOT LIKE ?",
  ).bind(t, FIRMA).first();
  // mimo-uzivatele: counts per feature over all accounts for the firm's review — no row leaves
  // ucty: accounts with the event in the last 30 days. pocet: events THIS
  // calendar month (ai.js starts each row's count again with a new month),
  // so only rows touched this month add theirs — never a lifetime total.
  const radky = await env.DB.prepare(
    "SELECT a.pouziti AS pouziti, a.druh AS druh, COUNT(DISTINCT a.uzivatel_id) AS ucty, " +
    "SUM(CASE WHEN a.posledni >= ? THEN a.pocet ELSE 0 END) AS pocet " +
    "FROM ai_pouziti a JOIN uzivatele u ON u.id = a.uzivatel_id " +
    "WHERE a.posledni > ? AND u.email NOT LIKE ? GROUP BY a.pouziti, a.druh",
  ).bind(zacatekMesice(new Date(t * 1000)), t - OKNO_S, FIRMA).all();
  const funkce = {};
  for (const r of radky.results || []) {
    if (!DRUHY.includes(r.druh) || !/^[a-z][a-z0-9_]{0,39}$/.test(String(r.pouziti))) continue;
    const f = funkce[r.pouziti] || (funkce[r.pouziti] = {});
    f[r.druh] = { ucty: Number(r.ucty) || 0, pocet: Number(r.pocet) || 0 };
  }
  return json({ aktivni_30d: Number((aktivni && aktivni.n) || 0), funkce }, 200, { "Cache-Control": "no-store" });
}
