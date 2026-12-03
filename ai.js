// simtegen-ai — z modulu AI SimteGenu, NEUPRAVOVAT V PRODUKTU (stavba ho obnoví).
//
// The product's side of AI features. Everything a product does with a
// language model goes through here and then through the firm's AI gateway
// (service binding AI_BRANA) — never to a provider directly (the CI's
// security check refuses provider addresses in product code).
//
// What this file decides, and why here: whether THIS account may use AI
// right now. The gateway does not know the account (it gets a digest) and
// should not: consent and credits are the product's relationship with its
// customer. The gateway's caps are the wall behind these checks.
//
//   off until switched on  — the customer (in a firm's app: its admin;
//                            the template has one account per user) turns
//                            the helper on; until then nothing is sent
//   credits                — 200 actions a month on a paid account, 20 for
//                            the whole trial (owner 29. 11. 2026); a demo
//                            account gets predictable sample answers
//   first-use notice       — text B (what is sent where, no sensitive data,
//                            check the result) must be confirmed once per
//                            account before the first suggestion; enforced
//                            here, not only on the page (legal review 1. 12.)
//   uses                   — only those declared in web/ai-funkce.json
//                            (purpose and output schema per use, written
//                            by the builder); the browser names a use, it
//                            never sends a prompt or a schema
//   no gateway             — the app works without AI: "nedostupne", and
//                            the page hides the button
//
// Preview deployments and local runs (VYVOJ=ano) and the demo account get
// predictable sample data (ukazka): no gateway call, no cost — the
// reviewer, the personas and every test see the same thing.
//
// Stored per account: on/off and when, actions used in a period, which
// feature was shown/used/accepted (counts, no text). All tables carry
// uzivatel_id, so export and erasure cover them (spolecne.js).

import { ted } from "./spolecne.js";
import { ocistiKontext, zrcadliHlaseni, MAX_DELKA } from "./schranka_sifra.js";

export const KREDIT_MESIC = 200;
export const KREDIT_ZKUSEBNI = 20;
export const MAX_TEXT = 20000;
const POUZITI = /^[a-z][a-z0-9_]{0,39}$/;
const DRUHY_MERENI = ["videli", "zkusili", "prijato", "upraveno", "zamitnuto", "nahlaseno"];
const UKAZKOVY_UCET = "@ukazka.invalid";
// The gateway is reached through the service binding; this host is never
// resolved on the internet (a binding ignores it).
const BRANA = "https://ai-brana.interni";

let definiceCache = null;

// web/ai-funkce.json: { "<use>": { "nazev": "…", "nazev_en": "…", "ucel": "…", "schema": {…} } }
export async function definice(context) {
  if (definiceCache) return definiceCache;
  try {
    const odpoved = await context.env.ASSETS.fetch(new URL("/ai-funkce.json", context.request.url));
    const data = odpoved.ok ? await odpoved.json() : {};
    definiceCache = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    definiceCache = {};
  }
  return definiceCache;
}

function ukazkovy(uzivatel) {
  return String(uzivatel.email || "").endsWith(UKAZKOVY_UCET);
}

function rezimUkazka(env, uzivatel) {
  return (env && env.VYVOJ === "ano") || ukazkovy(uzivatel);
}

// "plny" (paid this period), "zkusebni" (trial) or null (nothing to spend).
// The product's own predplatne state decides, like everywhere else — with
// one exception: the template's grace period (functions/api/_middleware.js
// ochrannaLhuta) shows an expired account as "aktivni" for up to 17 days
// while an ordered invoice waits for the bank. Nothing is paid yet, so AI
// gets at most what is left of the trial credit, never a paid month (build
// 23 review, 3. 12. 2026). The same counter as the trial, so a grace period
// cannot open a fresh allowance either.
export function tarif(predplatne) {
  if (!predplatne) return null;
  if (predplatne.stav === "aktivni" && predplatne.ochranna_lhuta) return "zkusebni";
  if (predplatne.stav === "aktivni") return "plny";
  if (predplatne.stav === "zkusebni") return "zkusebni";
  return null;
}

function obdobi(t, nyni = new Date()) {
  return t === "plny" ? nyni.toISOString().slice(0, 7) : "zkusebni";
}

async function otiskUctu(uzivatel) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`simtegen-ai|${uzivatel.id}`));
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function ucet(env, uzivatel) {
  const r = await env.DB.prepare("SELECT zapnuto, poucen FROM ai_ucty WHERE uzivatel_id = ?").bind(uzivatel.id).first();
  return { zapnuto: Boolean(r && r.zapnuto), poucen: Boolean(r && r.poucen) };
}

async function pouzito(env, uzivatel, t) {
  const r = await env.DB.prepare("SELECT pocet FROM ai_kredity WHERE uzivatel_id = ? AND obdobi = ?")
    .bind(uzivatel.id, obdobi(t)).first();
  return r ? Number(r.pocet) : 0;
}

export async function stav(context) {
  const { env, data } = context;
  const uzivatel = data.uzivatel;
  const funkce = await definice(context);
  const seznam = Object.entries(funkce).map(([pouziti, f]) => ({ pouziti, nazev: f.nazev, nazev_en: f.nazev_en }));
  if (!uzivatel) return { dostupne: false, duvod: "neprihlasen", funkce: seznam };
  if (data.ai_smi === false) return { dostupne: false, duvod: "role", zapnuto: false, zbyva: 0, funkce: seznam };
  const t = tarif(data.predplatne);
  const limit = t === "plny" ? KREDIT_MESIC : t === "zkusebni" ? KREDIT_ZKUSEBNI : 0;
  const ukazka = rezimUkazka(env, uzivatel);
  return {
    dostupne: seznam.length > 0 && (ukazka || Boolean(env.AI_BRANA)) && limit > 0,
    duvod: !seznam.length ? "bez_funkci" : !limit ? "predplatne" : (!ukazka && !env.AI_BRANA) ? "nedostupne" : null,
    ...await ucet(env, uzivatel),
    zbyva: Math.max(0, limit - await pouzito(env, uzivatel, t)),
    limit, tarif: t, ukazka, funkce: seznam,
  };
}

export async function prepni(context, zapni) {
  const { env, data } = context;
  await env.DB.prepare(
    "INSERT INTO ai_ucty (uzivatel_id, zapnuto, zmeneno) VALUES (?, ?, unixepoch()) " +
    "ON CONFLICT(uzivatel_id) DO UPDATE SET zapnuto = excluded.zapnuto, zmeneno = excluded.zmeneno",
  ).bind(data.uzivatel.id, zapni ? 1 : 0).run();
  return stav(context);
}

// The customer confirmed the first-use notice (text B). Kept with the time,
// so we can show when it was confirmed; switching off does not reset it.
export async function potvrdPouceni(context) {
  const { env, data } = context;
  await env.DB.prepare(
    "INSERT INTO ai_ucty (uzivatel_id, poucen) VALUES (?, unixepoch()) " +
    "ON CONFLICT(uzivatel_id) DO UPDATE SET poucen = CASE WHEN poucen > 0 THEN poucen ELSE excluded.poucen END",
  ).bind(data.uzivatel.id).run();
  return stav(context);
}

const NAHLASENI_ZA_HODINU = 5;

// "Nahlásit" on a suggestion: the suggestion itself goes into the product's
// reports (table hlaseni, mirrored ENCRYPTED like every report), so support
// sees what the AI got wrong. Kept 12 months like other reports — the policy
// (text D) and the processing agreement (text F) say so. Only the suggestion
// and the customer's optional note, never the text they pasted in.
export async function nahlasit(context, pouziti, navrhData, poznamka) {
  const { env, data, request } = context;
  const funkce = await definice(context);
  if (!POUZITI.test(String(pouziti)) || !(pouziti in funkce)) return { ok: false, kod: "neznama_funkce" };
  const nedavno = await env.DB.prepare("SELECT COUNT(*) AS n FROM hlaseni WHERE uzivatel_id = ? AND vytvoreno > ?")
    .bind(data.uzivatel.id, ted() - 3600).first();
  if (nedavno && nedavno.n >= NAHLASENI_ZA_HODINU) return { ok: false, kod: "tempo" };
  const hlavicka = `Nahlášený návrh pomocníka AI (funkce ${pouziti}).`;
  const pozn = String(poznamka || "").trim().slice(0, 500);
  let navrhText = "";
  try { navrhText = JSON.stringify(navrhData === undefined ? null : navrhData); } catch { navrhText = "null"; }
  const zbyva = MAX_DELKA - hlavicka.length - pozn.length - 40;
  if (navrhText.length > zbyva) navrhText = navrhText.slice(0, Math.max(0, zbyva - 1)) + "…";
  const text = [hlavicka, pozn ? `Poznámka: ${pozn}` : "", `Návrh: ${navrhText}`].filter(Boolean).join("\n");
  const vlozeno = await env.DB.prepare("INSERT INTO hlaseni (uzivatel_id, text) VALUES (?, ?) RETURNING id")
    .bind(data.uzivatel.id, text).first();
  let kontext = null;
  try { kontext = ocistiKontext({ adresa: new URL(request.url).pathname }); } catch { kontext = null; }
  const cislo = await zrcadliHlaseni(env, `Hlášení #${vlozeno.id}`, { zdroj: "ucet", id: vlozeno.id, text, kontext });
  if (cislo) {
    await env.DB.prepare("UPDATE hlaseni SET issue_cislo = ? WHERE id = ? AND uzivatel_id = ?")
      .bind(cislo, vlozeno.id, data.uzivatel.id).run();
  }
  await zapisMereni(env, data.uzivatel, pouziti, "nahlaseno");
  return { ok: true, id: vlozeno.id };
}

async function zapisMereni(env, uzivatel, pouziti, druh) {
  await env.DB.prepare(
    "INSERT INTO ai_pouziti (uzivatel_id, pouziti, druh, pocet, posledni) VALUES (?, ?, ?, 1, unixepoch()) " +
    "ON CONFLICT(uzivatel_id, pouziti, druh) DO UPDATE SET pocet = pocet + 1, posledni = excluded.posledni",
  ).bind(uzivatel.id, pouziti, druh).run();
}

export async function mereni(context, pouziti, druh) {
  const { env, data } = context;
  if (!POUZITI.test(String(pouziti)) || !DRUHY_MERENI.includes(druh)) return false;
  if (!(pouziti in await definice(context))) return false;
  await zapisMereni(env, data.uzivatel, pouziti, druh);
  return true;
}

// Sample data in the shape of the use's schema — the gateway's ukazka mode
// gives the same, so a page tested here behaves the same live.
export function ukazkovaData(schema) {
  const radek = {};
  for (const [jmeno, p] of Object.entries((schema && schema.pole) || {})) {
    if (p.typ === "text") radek[jmeno] = "Ukázka".slice(0, p.max || 200);
    else if (p.typ === "cislo" || p.typ === "cele") radek[jmeno] = p.min !== undefined ? p.min : 1;
    else if (p.typ === "ano_ne") radek[jmeno] = true;
    else radek[jmeno] = (p.hodnoty || [null])[0];
  }
  return schema && schema.seznam ? { polozky: [radek] } : radek;
}

// One action. Returns { ok: true, data, zbyva } or { ok: false, kod } where
// kod is one of: vypnuto, predplatne, kredit, neznama_funkce, neplatne,
// nedostupne, tempo, chyba. Never throws on the gateway's account.
export async function navrh(context, pouziti, text, jazyk) {
  const { env, data } = context;
  const uzivatel = data.uzivatel;
  const funkce = await definice(context);
  const f = POUZITI.test(String(pouziti)) ? funkce[pouziti] : null;
  if (!f) return { ok: false, kod: "neznama_funkce" };
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) return { ok: false, kod: "neplatne" };
  // Who may use AI in this product (an owner, not a read-only member) is
  // the product's rule: its middleware sets data.ai_smi = false. Credits,
  // periods and grace are this module's — a product never counts them
  // itself (CI: only ai.js writes the module's tables).
  if (data.ai_smi === false) return { ok: false, kod: "role" };
  const u = await ucet(env, uzivatel);
  if (!u.zapnuto) return { ok: false, kod: "vypnuto" };
  if (!u.poucen) return { ok: false, kod: "pouceni" };
  const t = tarif(data.predplatne);
  const limit = t === "plny" ? KREDIT_MESIC : t === "zkusebni" ? KREDIT_ZKUSEBNI : 0;
  if (!limit) return { ok: false, kod: "predplatne" };
  // Reserved BEFORE the call, in one statement: the counter goes up only
  // while it is under the limit, so parallel requests cannot all pass a
  // check that each made before any of them counted. Given back below when
  // the customer gets no answer.
  const rezervace = await env.DB.prepare(
    "INSERT INTO ai_kredity (uzivatel_id, obdobi, pocet) VALUES (?, ?, 1) " +
    "ON CONFLICT(uzivatel_id, obdobi) DO UPDATE SET pocet = pocet + 1 WHERE pocet < ? RETURNING pocet",
  ).bind(uzivatel.id, obdobi(t), limit).first();
  if (!rezervace) return { ok: false, kod: "kredit" };
  const pocet = Number(rezervace.pocet);
  await zapisMereni(env, uzivatel, pouziti, "zkusili");
  if (Math.random() < 0.05) await uklidKreditu(env, uzivatel, t);

  let vysledek;
  if (rezimUkazka(env, uzivatel)) {
    vysledek = { ok: true, data: ukazkovaData(f.schema), ukazka: true };
  } else if (!env.AI_BRANA || !env.AI_KLIC) {
    vysledek = { ok: false, kod: "nedostupne" };
  } else {
    try {
      const odpoved = await env.AI_BRANA.fetch(`${BRANA}/akce`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${env.AI_KLIC}` },
        body: JSON.stringify({ pouziti, ucel: f.ucel, schema: f.schema, text, jazyk: jazyk === "en" ? "en" : "cs",
          ucet: await otiskUctu(uzivatel), tarif: t }),
      });
      const j = await odpoved.json().catch(() => null);
      vysledek = j && j.ok ? { ok: true, data: j.data } : { ok: false, kod: (j && ["nedostupne", "tempo"].includes(j.kod)) ? j.kod : (odpoved.status === 503 ? "nedostupne" : "chyba") };
    } catch {
      vysledek = { ok: false, kod: "nedostupne" };
    }
  }
  if (!vysledek.ok) {
    // Credit only for an answer the customer got.
    await env.DB.prepare(
      "UPDATE ai_kredity SET pocet = pocet - 1 WHERE uzivatel_id = ? AND obdobi = ? AND pocet > 0",
    ).bind(uzivatel.id, obdobi(t)).run();
    return vysledek;
  }
  return { ...vysledek, zbyva: Math.max(0, limit - pocet) };
}

// Paid months older than the previous one are history nobody reads: the
// table keeps the current month, the previous one and the trial.
async function uklidKreditu(env, uzivatel, t) {
  const minuly = new Date();
  minuly.setUTCDate(1);
  minuly.setUTCMonth(minuly.getUTCMonth() - 1);
  await env.DB.prepare(
    "DELETE FROM ai_kredity WHERE uzivatel_id = ? AND obdobi != 'zkusebni' AND obdobi < ?",
  ).bind(uzivatel.id, minuly.toISOString().slice(0, 7)).run();
}
