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
//   consent B0             — switching on IS accepting the AI addenda of
//                            the terms and the processing agreement (text
//                            B0, lawyer 6. 12. 2026); the version and the
//                            time are stored, and an account without consent
//                            to the current version gets no suggestion —
//                            also one switched on before consent existed
//   credits                — 200 actions a month on a paid account, 20 for
//                            the whole trial (owner 29. 11. 2026); a demo
//                            account gets predictable sample answers
//   first-use notice       — text B (what is sent where, no sensitive data,
//                            check the result) must be confirmed once per
//                            account before the first suggestion; enforced
//                            here, not only on the page (legal review 1. 12.)
//   photos                 — a use with "vstup": "foto" reads a photo
//                            instead of text (lawyer 6. 12. 2026): text B2
//                            (no people, no plates, no ID documents) once
//                            before the first photo, enforced here too; the
//                            page sends a redrawn JPEG ≤ 1600 px, the
//                            gateway cleans it again; never stored, one
//                            photo = one credit, nothing read = no credit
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
// Stored per account: on/off and when, which version of the AI addenda was
// accepted and when (consent B0), actions used in a period, which
// feature was shown/used/accepted (counts, no text). All tables carry
// uzivatel_id, so export and erasure cover them (spolecne.js).

import { databazeSablony, tedSablony, uzivatelSablony } from "./d1_hranice.js";
import { ocistiKontext, zrcadliHlaseni, MAX_DELKA } from "./schranka_sifra.js";
// Template infrastructure in every product with a database (refreshed with
// the middleware that imports it), so the module may rely on it.
import { brzdaHlaseni } from "./ochrana.js";

// The version of the AI addenda (texts D, E, F in vykresli_zasady.py) that
// text B0 accepts. Bump it — together with SOUHLAS_VERZE in web/ai.js —
// when the lawyer changes those texts: every account then confirms B0 again
// before its next suggestion, so the stored consent always names the terms
// the customer actually saw.
export const SOUHLAS_VERZE = "2026-12-06";
// A product with a photo use adds the photo addenda (texts D, E, F for
// photos) to its terms: consent to the same B0 text then means more, so the
// stored version says which set the customer accepted, and a product that
// gains its first photo use asks every account again.
const FOTO_VERZE = "+foto";
// base64 of the gateway's 1.5 MB (ai_worker/src/obrazek.js MAX_OBRAZEK_B).
export const MAX_OBRAZEK = 2000000;
// The only place with these numbers: SimteGen reads them from here into the
// product's price list (meny.ai_limit_z) — keep the two lines this shape.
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
// Kept for the isolate's life only when it was read: a failed fetch (a
// transient asset error, a 5xx) answers "no uses" for THIS request and is
// tried again on the next one. Caching the empty answer switched AI off for
// every customer on that isolate until Cloudflare recycled it. A 404 is an
// answer (the product has no AI uses) and is cached like a file.
export async function definice(context) {
  if (definiceCache) return definiceCache;
  try {
    const odpoved = await context.env.ASSETS.fetch(new URL("/ai-funkce.json", context.request.url));
    if (odpoved.status === 404) {
      definiceCache = {};
    } else if (odpoved.ok) {
      const data = await odpoved.json();
      definiceCache = data && typeof data === "object" && !Array.isArray(data) ? data : {};
    } else {
      return {};
    }
  } catch {
    return {};
  }
  return definiceCache;
}

function jeFoto(f) {
  return Boolean(f) && f.vstup === "foto";
}

// The version of the addenda this product's B0 consent covers now.
async function souhlasVerze(context) {
  return SOUHLAS_VERZE + (Object.values(await definice(context)).some(jeFoto) ? FOTO_VERZE : "");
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
// ochrannaLhuta) shows an expired account as "aktivni" until the ordered
// invoice is due (and three days for the bank). Nothing is paid yet, so AI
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

// The paid credit's period: a month of the customer's OWN subscription, not
// a calendar month (owner, build 23, 3. 12. 2026). With calendar months a
// customer who pays on the 20th got 200 actions until the 31st and another
// 200 on the 1st. The windows end on the subscription's day: plati_do,
// a month before it, two months before … the current one is the window
// whose end is the first such day after now. Its end date ("RRRR-MM-DD")
// is the key, so a renewal (plati_do a month later) keeps the current
// window and its count, and a yearly subscription still gets 200 a month.
// Without plati_do (an old product's state) the calendar month, as before.
export function obdobi(t, predplatne, nyni = new Date()) {
  if (t !== "plny") return "zkusebni";
  const konec = Number(predplatne && predplatne.plati_do);
  if (!Number.isFinite(konec) || konec <= 0) return nyni.toISOString().slice(0, 7);
  const k = new Date(konec * 1000);
  // k months before the end, on the same day (the last day of a shorter
  // month): always counted from plati_do itself, so windows do not drift.
  const zpet = (n) => {
    const r = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() - n, 1));
    const posledni = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
    r.setUTCDate(Math.min(k.getUTCDate(), posledni));
    return r;
  };
  let n = 0;
  while (n < 240 && zpet(n + 1) > nyni) n += 1;
  return zpet(n).toISOString().slice(0, 10);
}

async function otiskUctu(uzivatel) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`simtegen-ai|${uzivatel.id}`));
  return [...new Uint8Array(b)].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function ucet(env, uzivatel, verze) {
  const r = await databazeSablony(env).prepare("SELECT zapnuto, poucen, poucen_foto, souhlas_verze FROM ai_ucty WHERE uzivatel_id = ?")
    .bind(uzivatel.id).first();
  return { zapnuto: Boolean(r && r.zapnuto), poucen: Boolean(r && r.poucen), poucen_foto: Boolean(r && r.poucen_foto),
    souhlas: Boolean(r && r.souhlas_verze === verze) };
}

async function pouzito(env, uzivatel, t, predplatne) {
  const r = await databazeSablony(env).prepare("SELECT pocet FROM ai_kredity WHERE uzivatel_id = ? AND obdobi = ?")
    .bind(uzivatel.id, obdobi(t, predplatne)).first();
  return r ? Number(r.pocet) : 0;
}

export async function stav(context) {
  const { env, data } = context;
  const uzivatel = uzivatelSablony(context);
  const funkce = await definice(context);
  const seznam = Object.entries(funkce).map(([pouziti, f]) => ({ pouziti, nazev: f.nazev, nazev_en: f.nazev_en,
    vstup: jeFoto(f) ? "foto" : "text" }));
  if (!uzivatel) return { dostupne: false, duvod: "neprihlasen", funkce: seznam };
  if (data.ai_smi === false) return { dostupne: false, duvod: "role", zapnuto: false, zbyva: 0, funkce: seznam };
  const t = tarif(data.predplatne);
  const limit = t === "plny" ? KREDIT_MESIC : t === "zkusebni" ? KREDIT_ZKUSEBNI : 0;
  const ukazka = rezimUkazka(env, uzivatel);
  return {
    dostupne: seznam.length > 0 && (ukazka || Boolean(env.AI_BRANA)) && limit > 0,
    duvod: !seznam.length ? "bez_funkci" : !limit ? "predplatne" : (!ukazka && !env.AI_BRANA) ? "nedostupne" : null,
    ...await ucet(env, uzivatel, await souhlasVerze(context)),
    zbyva: Math.max(0, limit - await pouzito(env, uzivatel, t, data.predplatne)),
    limit, tarif: t, ukazka, funkce: seznam,
  };
}

// Switching on needs consent B0 to the current version: given now (the
// page sends the version whose text it showed) or stored before. Without it
// the helper stays off and the answer says why (kod "souhlas") — the page
// shows B0 and tries again. Switching off needs nothing and keeps the
// stored consent. The first time a version was accepted is kept: that is
// when the addendum became part of the contract. `souhlas` names the B0
// text the page showed; what is stored is the addenda set it covers here
// (souhlasVerze — with or without the photo addenda).
export async function prepni(context, zapni, souhlas) {
  const { env } = context;
  const uzivatel = uzivatelSablony(context);
  if (!zapni) {
    await databazeSablony(env).prepare(
      "INSERT INTO ai_ucty (uzivatel_id, zapnuto, zmeneno) VALUES (?, 0, unixepoch()) " +
      "ON CONFLICT(uzivatel_id) DO UPDATE SET zapnuto = 0, zmeneno = excluded.zmeneno",
    ).bind(uzivatel.id).run();
    return stav(context);
  }
  const verze = await souhlasVerze(context);
  if (souhlas !== SOUHLAS_VERZE && !(await ucet(env, uzivatel, verze)).souhlas) {
    return { ...await stav(context), ok: false, kod: "souhlas" };
  }
  await databazeSablony(env).prepare(
    "INSERT INTO ai_ucty (uzivatel_id, zapnuto, zmeneno, souhlas_verze, souhlas_kdy) " +
    "VALUES (?, 1, unixepoch(), ?, unixepoch()) " +
    "ON CONFLICT(uzivatel_id) DO UPDATE SET zapnuto = 1, zmeneno = excluded.zmeneno, " +
    "souhlas_kdy = CASE WHEN souhlas_verze IS excluded.souhlas_verze THEN souhlas_kdy ELSE excluded.souhlas_kdy END, " +
    "souhlas_verze = excluded.souhlas_verze",
  ).bind(uzivatel.id, verze).run();
  return stav(context);
}

// The customer confirmed the first-use notice (text B, or B2 before the
// first photo). Kept with the time, so we can show when it was confirmed;
// switching off does not reset it. Two fixed statements, never a column
// name from the request.
export async function potvrdPouceni(context, foto = false) {
  const { env } = context;
  const dotaz = foto
    ? databazeSablony(env).prepare(
      "INSERT INTO ai_ucty (uzivatel_id, poucen_foto) VALUES (?, unixepoch()) " +
      "ON CONFLICT(uzivatel_id) DO UPDATE SET poucen_foto = CASE WHEN poucen_foto > 0 THEN poucen_foto ELSE excluded.poucen_foto END")
    : databazeSablony(env).prepare(
      "INSERT INTO ai_ucty (uzivatel_id, poucen) VALUES (?, unixepoch()) " +
      "ON CONFLICT(uzivatel_id) DO UPDATE SET poucen = CASE WHEN poucen > 0 THEN poucen ELSE excluded.poucen END");
  await dotaz.bind(uzivatelSablony(context).id).run();
  return stav(context);
}

const NAHLASENI_ZA_HODINU = 5;

// "Nahlásit" on a suggestion: the suggestion itself goes into the product's
// reports (table hlaseni, mirrored ENCRYPTED like every report), so support
// sees what the AI got wrong. Kept 12 months — the policy (text D) and the
// processing agreement (text F) say so; the template's daily pass erases it
// here (upominky.py promaz_navrhy_ai, by the first sentence below: change
// both), SimteGen its own copy (schranka.promaz_navrhy_ai). Only the suggestion
// and the customer's optional note, never the text they pasted in.
//
// The same caps as any report (audit 12. 12. 2026, A-02): five an hour per
// account, then the product's hourly cap shared with /api/hlaseni and
// /api/nahlasit (ochrana.brzdaHlaseni) — every report is a public issue and
// a triage on the firm's machine, and a script with many throwaway
// accounts must not flood either. Here, in the module, because the
// template middleware's report caps guard only /api/hlaseni and a
// product's own middleware may not exist. A demo account reports nothing:
// it only ever sees made-up sample suggestions (rezimUkazka), and anyone
// can make many demo accounts.
export async function nahlasit(context, pouziti, navrhData, poznamka) {
  const { env, request } = context;
  if (ukazkovy(uzivatelSablony(context))) return { ok: false, kod: "ukazka" };
  const funkce = await definice(context);
  if (!POUZITI.test(String(pouziti)) || !(pouziti in funkce)) return { ok: false, kod: "neznama_funkce" };
  const nedavno = await databazeSablony(env).prepare("SELECT COUNT(*) AS n FROM hlaseni WHERE uzivatel_id = ? AND vytvoreno > ?")
    .bind(uzivatelSablony(context).id, tedSablony() - 3600).first();
  if (nedavno && nedavno.n >= NAHLASENI_ZA_HODINU) return { ok: false, kod: "tempo" };
  // After the account's own limit: an account already over it must not
  // spend the product's cap for everyone else.
  if (!(await brzdaHlaseni(env))) return { ok: false, kod: "tempo" };
  const hlavicka = `Nahlášený návrh pomocníka AI (funkce ${pouziti}).`;
  const pozn = String(poznamka || "").trim().slice(0, 500);
  let navrhText = "";
  try { navrhText = JSON.stringify(navrhData === undefined ? null : navrhData); } catch { navrhText = "null"; }
  const zbyva = MAX_DELKA - hlavicka.length - pozn.length - 40;
  if (navrhText.length > zbyva) navrhText = navrhText.slice(0, Math.max(0, zbyva - 1)) + "…";
  const text = [hlavicka, pozn ? `Poznámka: ${pozn}` : "", `Návrh: ${navrhText}`].filter(Boolean).join("\n");
  const vlozeno = await databazeSablony(env).prepare("INSERT INTO hlaseni (uzivatel_id, text) VALUES (?, ?) RETURNING id")
    .bind(uzivatelSablony(context).id, text).first();
  let kontext = null;
  try { kontext = ocistiKontext({ adresa: new URL(request.url).pathname }); } catch { kontext = null; }
  // `ai` is how SimteGen knows this came from "Nahlásit" (schranka.ai_pouziti):
  // set here, inside the cipher, where an ordinary report cannot put it —
  // the first sentence alone anyone could type into the report form.
  const cislo = await zrcadliHlaseni(env, `Hlášení #${vlozeno.id}`, { zdroj: "ucet", id: vlozeno.id, text, kontext,
    ai: pouziti });
  if (cislo) {
    await databazeSablony(env).prepare("UPDATE hlaseni SET issue_cislo = ? WHERE id = ? AND uzivatel_id = ?")
      .bind(cislo, vlozeno.id, uzivatelSablony(context).id).run();
  }
  await zapisMereni(env, uzivatelSablony(context), pouziti, "nahlaseno");
  return { ok: true, id: vlozeno.id };
}

// The start of the current calendar month (UTC), in unix seconds.
export function zacatekMesice(nyni = new Date()) {
  return Math.floor(Date.UTC(nyni.getUTCFullYear(), nyni.getUTCMonth(), 1) / 1000);
}

// pocet counts THIS calendar month: the first event of a new month starts
// it again at 1. A lifetime count made the review's "views" (souhrn.js)
// grow for ever — an account active a year ago still added every view it
// ever had, and a feature nobody looks at any more read as well seen. A
// month needs no new column (and stores nothing new about the account);
// souhrn.js counts only rows of this month.
async function zapisMereni(env, uzivatel, pouziti, druh) {
  await databazeSablony(env).prepare(
    "INSERT INTO ai_pouziti (uzivatel_id, pouziti, druh, pocet, posledni) VALUES (?, ?, ?, 1, unixepoch()) " +
    "ON CONFLICT(uzivatel_id, pouziti, druh) DO UPDATE SET " +
    "pocet = CASE WHEN posledni >= ? THEN pocet + 1 ELSE 1 END, posledni = excluded.posledni",
  ).bind(uzivatel.id, pouziti, druh, zacatekMesice()).run();
}

export async function mereni(context, pouziti, druh) {
  const { env } = context;
  if (!POUZITI.test(String(pouziti)) || !DRUHY_MERENI.includes(druh)) return false;
  if (!(pouziti in await definice(context))) return false;
  await zapisMereni(env, uzivatelSablony(context), pouziti, druh);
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

// True when a photo gave nothing: every field empty, or no rows. Credit
// back and "Ze snímku se nepodařilo nic přečíst" — an empty form is not an
// answer the customer got.
function prazdne(d) {
  if (!d || typeof d !== "object") return true;
  if (Array.isArray(d.polozky)) return d.polozky.length === 0 || d.polozky.every(prazdne);
  return Object.values(d).every((v) => v === null || v === "" || v === undefined);
}

// One action. Returns { ok: true, data, zbyva } or { ok: false, kod } where
// kod is one of: vypnuto, souhlas, pouceni, pouceni_foto, predplatne, kredit,
// neznama_funkce, neplatne, neprecteno, nedostupne, tempo, chyba. Never
// throws on the gateway's account. A photo use takes `obrazek` (base64
// JPEG from SimteGen.ai.foto) and no text; a text use takes no photo.
export async function navrh(context, pouziti, text, jazyk, obrazek) {
  const { env, data } = context;
  const uzivatel = uzivatelSablony(context);
  const funkce = await definice(context);
  const f = POUZITI.test(String(pouziti)) ? funkce[pouziti] : null;
  if (!f) return { ok: false, kod: "neznama_funkce" };
  const foto = jeFoto(f);
  if (foto) {
    // The gateway checks the picture itself (JPEG, ≤ 1600 px, metadata
    // out); here only what keeps junk off it.
    if (typeof obrazek !== "string" || !obrazek || obrazek.length > MAX_OBRAZEK || !obrazek.startsWith("/9j/")) {
      return { ok: false, kod: "neplatne" };
    }
    text = "";
  } else if (obrazek !== undefined && obrazek !== null) {
    return { ok: false, kod: "neplatne" };
  } else if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) {
    return { ok: false, kod: "neplatne" };
  }
  // Who may use AI in this product (an owner, not a read-only member) is
  // the product's rule: its middleware sets data.ai_smi = false. Credits,
  // periods and grace are this module's — a product never counts them
  // itself (CI: only ai.js writes the module's tables).
  if (data.ai_smi === false) return { ok: false, kod: "role" };
  const u = await ucet(env, uzivatel, await souhlasVerze(context));
  if (!u.zapnuto) return { ok: false, kod: "vypnuto" };
  // Checked here, not only when switching on: an account switched on before
  // B0 existed (the pilot), or before the addenda changed, must accept the
  // current version before anything more is sent.
  if (!u.souhlas) return { ok: false, kod: "souhlas" };
  // Text B before pasted text, B2 before a photo — B2 even after B.
  if (foto ? !u.poucen_foto : !u.poucen) return { ok: false, kod: foto ? "pouceni_foto" : "pouceni" };
  const t = tarif(data.predplatne);
  const limit = t === "plny" ? KREDIT_MESIC : t === "zkusebni" ? KREDIT_ZKUSEBNI : 0;
  if (!limit) return { ok: false, kod: "predplatne" };
  // One key for the whole action: the reservation and its refund must hit
  // the same row even if the call spans a window's end.
  const klicObdobi = obdobi(t, data.predplatne);
  // Reserved BEFORE the call, in one statement: the counter goes up only
  // while it is under the limit, so parallel requests cannot all pass a
  // check that each made before any of them counted. Given back below when
  // the customer gets no answer.
  const rezervace = await databazeSablony(env).prepare(
    "INSERT INTO ai_kredity (uzivatel_id, obdobi, pocet) VALUES (?, ?, 1) " +
    "ON CONFLICT(uzivatel_id, obdobi) DO UPDATE SET pocet = pocet + 1 WHERE pocet < ? RETURNING pocet",
  ).bind(uzivatel.id, klicObdobi, limit).first();
  if (!rezervace) return { ok: false, kod: "kredit" };
  const pocet = Number(rezervace.pocet);
  await zapisMereni(env, uzivatel, pouziti, "zkusili");
  if (Math.random() < 0.05) await uklidKreditu(env, uzivatel);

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
          ucet: await otiskUctu(uzivatel), tarif: t, ...(foto ? { obrazek } : {}) }),
      });
      const j = await odpoved.json().catch(() => null);
      vysledek = j && j.ok ? { ok: true, data: j.data } : { ok: false, kod: (j && ["nedostupne", "tempo"].includes(j.kod)) ? j.kod : (odpoved.status === 503 ? "nedostupne" : "chyba") };
    } catch {
      vysledek = { ok: false, kod: "nedostupne" };
    }
  }
  if (foto && vysledek.ok && !vysledek.ukazka && prazdne(vysledek.data)) vysledek = { ok: false, kod: "neprecteno" };
  if (!vysledek.ok) {
    // Credit only for an answer the customer got — within the daily cap
    // for failures the gateway already paid for (vratitKredit).
    if (await vratitKredit(env, uzivatel, vysledek.kod)) {
      await databazeSablony(env).prepare(
        "UPDATE ai_kredity SET pocet = pocet - 1 WHERE uzivatel_id = ? AND obdobi = ? AND pocet > 0",
      ).bind(uzivatel.id, klicObdobi).run();
    }
    return vysledek;
  }
  return { ...vysledek, zbyva: Math.max(0, limit - pocet) };
}

// Failures whose credit comes back without counting: the gateway refused
// BEFORE calling a model (cap, regulation, rate limit, no binding), so
// nobody paid for them.
const VRACENI_ZDARMA = ["nedostupne", "tempo"];
// At most this many PAID failures a day ("chyba": the answer broke the
// schema; "neprecteno": an empty read of a photo) give the credit back.
// Without a cap the refund made those calls free for the account and
// unlimited for the product: at the gateway's 10 actions a minute one
// account could spend the product's whole monthly AI cap on failed calls
// (unreadable photos on purpose) and switch AI off for every paying
// customer. 10 a day is far above an honest day — a few blurred photos, a
// rare schema miss — and bounds the extra paid calls to ~300 a month per
// account on top of its credits. Past the cap a failure costs its credit,
// as the terms allow ("a photo counts towards the monthly limit").
export const MAX_VRACENI_DEN = 10;
const VRACENO = "vraceno-";

// Whether this failure gives the credit back. The day's count lives in
// ai_kredity under the key "vraceno-RRRR-MM-DD" (UTC): no new table (the
// module's tables are in the policy and in export/erasure already), and
// the same one-statement guard as the reservation, so parallel failures
// cannot all slip under the cap.
async function vratitKredit(env, uzivatel, kod) {
  if (VRACENI_ZDARMA.includes(kod)) return true;
  const den = VRACENO + new Date().toISOString().slice(0, 10);
  const r = await databazeSablony(env).prepare(
    "INSERT INTO ai_kredity (uzivatel_id, obdobi, pocet) VALUES (?, ?, 1) " +
    "ON CONFLICT(uzivatel_id, obdobi) DO UPDATE SET pocet = pocet + 1 WHERE pocet < ? RETURNING pocet",
  ).bind(uzivatel.id, den, MAX_VRACENI_DEN).first();
  return Boolean(r);
}

// Paid periods older than the previous calendar month are history nobody
// reads: the table keeps the current window, the one before and the trial.
// Keys are "RRRR-MM" (calendar) or "RRRR-MM-DD" (a window's end): both
// compare as text against the previous month's "RRRR-MM". The daily refund
// counters ("vraceno-…", after every date key in text order) live only today.
async function uklidKreditu(env, uzivatel) {
  const minuly = new Date();
  minuly.setUTCDate(1);
  minuly.setUTCMonth(minuly.getUTCMonth() - 1);
  await databazeSablony(env).prepare(
    "DELETE FROM ai_kredity WHERE uzivatel_id = ? AND obdobi != 'zkusebni' AND obdobi < ?",
  ).bind(uzivatel.id, minuly.toISOString().slice(0, 7)).run();
  await databazeSablony(env).prepare(
    "DELETE FROM ai_kredity WHERE uzivatel_id = ? AND obdobi LIKE ? AND obdobi < ?",
  ).bind(uzivatel.id, `${VRACENO}%`, VRACENO + new Date().toISOString().slice(0, 10)).run();
}
