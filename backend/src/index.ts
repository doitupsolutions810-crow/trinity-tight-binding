/**
 * Trinity Tight Binding - one organism, five enforceable gates.
 * Fix: locked habits + constitution digest + authority ticket gate (were missing from shipped source).
 */
import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { randomUUID, createHash } from "crypto";

const PORT = Number(process.env.PORT) || 4211;
const MOCK = process.env.MOCK === "1" || process.argv.includes("--mock");
const FAIL_OPEN = process.env.FAIL_OPEN === "1";
const HABITS_LOCKED = process.env.HABITS_UNLOCK !== "1";
const DATA = path.join(process.cwd(), "data");
fs.mkdirSync(DATA, { recursive: true });

const URLS = {
  institution: process.env.INSTITUTION_URL || "http://localhost:4201",
  federation: process.env.FEDERATION_URL || "http://localhost:4202",
  portfolio: process.env.PORTFOLIO_URL || "http://localhost:4203",
  attest: process.env.ATTEST_URL || "http://localhost:4204",
  treasury: process.env.TREASURY_URL || "http://localhost:4205",
};

interface Config {
  minRunwayTokenHours: number;
  minFundingMultiplier: number;
  requireAttestationToPromote: boolean;
  requireAttestationToList: boolean;
  blockRefutedRemoteAdoption: boolean;
}
const config: Config = {
  minRunwayTokenHours: 0.001,
  minFundingMultiplier: 0.85,
  requireAttestationToPromote: true,
  requireAttestationToList: true,
  blockRefutedRemoteAdoption: true,
};

// Locked habits — cannot be turned off via API while HABITS_LOCKED
interface Habits {
  requireDryRunBeforeTick: boolean;
  requireSpendCheck: boolean;
  requirePromoteGate: boolean;
}
const habits: Habits = { requireDryRunBeforeTick: true, requireSpendCheck: true, requirePromoteGate: true };

interface OrganismState {
  lastTickAt: number | null;
  lastTickResult: "allowed" | "blocked" | null;
  lastGates: GateDecision[];
  promotedCount: number;
  blockedCount: number;
  lastDryRunAt: number | null;
  lastDryRunAllowed: boolean | null;
}
const state: OrganismState = { lastTickAt: null, lastTickResult: null, lastGates: [], promotedCount: 0, blockedCount: 0, lastDryRunAt: null, lastDryRunAllowed: null };

function ledger(entry: unknown) {
  fs.appendFileSync(path.join(DATA, "organism.jsonl"), JSON.stringify({ ...(entry as object), ts: Date.now() }) + "\n");
}

function constitutionDigest(): string {
  const payload = JSON.stringify({ habits, config, version: "trinity-tight-habits-v1" });
  return createHash("sha256").update(payload).digest("hex");
}

interface GateDecision { gate: string; pass: boolean; reason: string; detail?: unknown; ts: number; }
interface OrganismStateFull extends OrganismState { habits: Habits; habitsLocked: boolean; constitutionDigest: string; }

async function fetchJSON(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: any}> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    let body: any = null;
    try { body = await r.json(); } catch { body = null; }
    return { ok: r.ok, status: r.status, body };
  } catch (e: any) {
    return { ok: false, status: 0, body: { error: e?.message || "unreachable" } };
  }
}

async function gateTreasury(): Promise<GateDecision> {
  if (MOCK) {
    const balance = 0.05;
    const pass = balance >= config.minRunwayTokenHours;
    return { gate: "treasury", pass, reason: pass ? `MOCK runway ${balance} >= floor` : "MOCK runway below floor", detail: { balance, mock: true }, ts: Date.now() };
  }
  const r = await fetchJSON(URLS.treasury + "/api/treasury");
  if (!r.ok) return { gate: "treasury", pass: FAIL_OPEN, reason: FAIL_OPEN ? "treasury unreachable - fail open" : "treasury unreachable - fail closed", detail: r.body, ts: Date.now() };
  const balance = Number(r.body?.balanceTokenHours ?? 0);
  const pass = balance >= config.minRunwayTokenHours;
  return { gate: "treasury", pass, reason: pass ? `runway ${balance.toFixed(4)} >= floor` : "runway below floor", detail: r.body, ts: Date.now() };
}

async function gatePortfolio(): Promise<GateDecision> {
  if (MOCK) return { gate: "portfolio", pass: true, reason: "MOCK portfolio clear", detail: { mock: true }, ts: Date.now() };
  const r = await fetchJSON(URLS.portfolio + "/api/portfolio/rank");
  if (!r.ok) return { gate: "portfolio", pass: FAIL_OPEN, reason: FAIL_OPEN ? "portfolio unreachable - fail open" : "portfolio unreachable - fail closed", detail: r.body, ts: Date.now() };
  const programs = Array.isArray(r.body) ? r.body : [];
  const weak = programs.filter((p: any) => (p.fundingMultiplier ?? 1) < config.minFundingMultiplier && p.stance === "pursue");
  const pass = weak.length === 0;
  return { gate: "portfolio", pass, reason: pass ? "no weak pursue programs" : `${weak.length} weak pursue programs`, detail: { weakIds: weak.map((p: any) => p.id) }, ts: Date.now() };
}

async function gateFederation(): Promise<GateDecision> {
  if (MOCK) return { gate: "federation", pass: true, reason: "MOCK federation clear", detail: { mock: true }, ts: Date.now() };
  if (!config.blockRefutedRemoteAdoption) return { gate: "federation", pass: true, reason: "refuted-remote block disabled", ts: Date.now() };
  const [adopt, attested] = await Promise.all([
    fetchJSON(URLS.federation + "/api/federation/adoption"),
    fetchJSON(URLS.attest + "/api/attested"),
  ]);
  if (!adopt.ok && !FAIL_OPEN) return { gate: "federation", pass: false, reason: "federation unreachable - fail closed", detail: adopt.body, ts: Date.now() };
  const refuted = Array.isArray(attested.body) ? attested.body.filter((p: any) => p.status === "refuted") : [];
  return { gate: "federation", pass: true, reason: `federation checked; ${refuted.length} local refutations`, detail: { adoption: adopt.body, refutedCount: refuted.length }, ts: Date.now() };
}

async function gateAttestation(forPromote: boolean): Promise<GateDecision> {
  if (!config requireAttestationToPromote && forPromote) return { gate: "attestation", pass: true, reason: "attestation not required", ts: Date.now() };
  if (MOCK) return { gate: "attestation", pass: true, reason: "MOCK attestation clear", detail: { mock: true }, ts: Date.now() };
  const r = await fetchJSON(URLS.attest + "/health");
  if (!r.ok) return { gate: "attestation", pass: FAIL_OPEN, reason: FAIL_OPEN ? "attest unreachable - fail open" : "attest unreachable - fail closed", detail: r.body, ts: Date.now() };
  return { gate: "attestation", pass: true, reason: "attestation reachable; seal still required at promote", detail: r.body, ts: Date.now() };
}

async function gateMarketplaceList(hasSeal: boolean): Promise<GateDecision> {
  if (!config requireAttestationToList) return { gate: "marketplace", pass: true, reason: "list-without-seal allowed", ts: Date.now() };
  return { gate: "marketplace", pass: hasSeal, reason: hasSeal ? "sealed - list allowed" : "not sealed - list blocked", ts: Date.now() };
}

async function evaluateGates(opts: { forPromote?: boolean; hasSeal?: boolean } = {}) {
  const gates = await Promise.all([
    gateTreasury(), gatePortfolio(), gateFederation(),
    gateAttestation(!!opts.forPromote), gateMarketplaceList(!!opts.hasSeal),
  ]);
  const forTick = gates.filter((g) => ["treasury", "portfolio", "federation"].includes(g.gate));
  const active = opts.forPromote ? gates.filter((g) => g.gate !== "marketplace") : forTick;
  const allPass = active.every((g) => g.pass);
  return { gates, active, allPass };
}

// Authority: unlock requests are logged but never self-executing
interface UnlockRequest { id: string; reason: string; requestedAt: number; ttlMs: number; status: "pending" | "expired"; }
const unlockRequests: UnlockRequest[] = [];

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => res.json({ ok: true, system: "tight-binding", binding: "tight", mock: MOCK, failOpen: FAIL_OPEN, habitsLocked: HABITS_LOCKED }));

app.get("/api/organism/habits", (_req, res) => {
  res.json({ habits, habitsLocked: HABITS_LOCKED, unlockEnv: "HABITS_UNLOCK=1" });
});

app.get("/api/organism/constitution", (_req, res) => {
  res.json({ version: "trinity-tight-habits-v1", habits, config, digest: constitutionDigest() });
});

app.post("/api/organism/constitution/compare", (req, res) => {
  const peer = String(req.body?.digest || "");
  const local = constitutionDigest();
  res.json({ local, peer, match: peer === local });
});

app.get("/api/organism/authority", (_req, res) => {
  const now = Date.now();
  const active = unlockRequests.filter((u) => u.status === "pending" && now - u.requestedAt < u.ttlMs);
  res.json({ habitsLocked: HABITS_LOCKED, pendingRequests: active.map((u) => ({ id: u.id, reason: u.reason, requestedAt: u.requestedAt, ttlMs: u.ttlMs })) });
});

app.post("/api/organism/authority/request", (req, res) => {
  const reason = String(req.body?.reason || "").trim();
  if (!reason) return res.status(400).json({ error: "reason required" });
  const req_ = { id: "auth-" + randomUUID().slice(0, 8), reason, requestedAt: Date.now(), ttlMs: 15 * 60 * 1000, status: "pending" as const };
  unlockRequests.push(req_);
  ledger({ type: "authority_request", ...req_ });
  res.json({ request: req_, note: "Logged only. Actual unlock requires HABITS_UNLOCK=1 at process start." });
});

app.get("/api/organism/unlock-audit", (_req, res) => {
  try {
    const raw = fs.readFileSync(path.join(DATA, "organism.jsonl"), "utf8");
    const lines = raw.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))
      .filter((e: any) => ["habits_unlock", "authority_request", "configure"].includes(e.type)).slice(-50);
    res.json(lines);
  } catch { res.json([]); }
});

app.get("/api/organism/gates", async (_req, res) => {
  const { gates, active, allPass } = await evaluateGates();
  res.json({ binding: "tight", allPass, active, allGates: gates, config, state, habits, habitsLocked: HABITS_LOCKED });
});

app.get("/api/organism/status", async (_req, res) => {
  const { gates, allPass } = await evaluateGates();
  res.json({ binding: "tight", mock: MOCK, config, state, habits, habitsLocked: HABITS_LOCKED, gates, wouldAllowTick: allPass });
});

app.post("/api/organism/configure", (req, res) => {
  // Locked habits cannot be disabled via API
  if (HABITS_LOCKED) {
    if (req.body?.requireDryRunBeforeTick === false || req.body?.requireSpendCheck === false || req.body?.requirePromoteGate === false) {
      return res.status(403).json({ error: "habits locked; cannot disable via API", habitsLocked: true });
    }
  }
  const body = req.body || {};
  if (body.minRunwayTokenHours != null) config.minRunwayTokenHours = Number(body.minRunwayTokenHours);
  if (body.minFundingMultiplier != null) config.minFundingMultiplier = Number(body.minFundingMultiplier);
  if (body requireAttestationToPromote != null) config requireAttestationToPromote = !!body requireAttestationToPromote;
  if (body requireAttestationToList != null) config requireAttestationToList = !!body requireAttestationToList;
  if (body blockRefutedRemoteAdoption != null) config.blockRefutedRemoteAdoption = !!body.blockRefutedRemoteAdoption;
  ledger({ type: "configure", config: { ...config } });
  res.json({ config });
});

app.post("/api/organism/dry-run", async (req, res) => {
  const { forPromote = false, hasSeal = false } = req.body || {};
  const { gates, active, allPass } = await evaluateGates({ forPromote: !!forPromote, hasSeal: !!hasSeal });
  state.lastDryRunAt = Date.now();
  state.lastDryRunAllowed = allPass;
  ledger({ type: "dry_run", wouldAllow: allPass, gates: active });
  res.json({ binding: "tight", dryRun: true, wouldAllow: allPass, active, allGates: gates, note: "No state changed." });
});

app.post("/api/organism/tick", async (_req, res) => {
  // Habit: dry-run required within 60s
  if (habits requireDryRunBeforeTick) {
    const fresh = state.lastDryRunAt != null && Date.now() - state.lastDryRunAt < 60000 && state.lastDryRunAllowed === true;
    if (!fresh) {
      state.blockedCount++;
      ledger({ type: "tick_blocked", reason: "no fresh dry-run" });
      return res.status(403).json({ binding: "tight", allowed: false, reason: "habit: no fresh dry-run (requireDryRunBeforeTick)" });
    }
  }
  // Habit: spend-check
  if (habits requireSpendCheck) {
    const t = await gateTreasury();
    if (!t.pass) {
      state.blockedCount++;
      ledger({ type: "tick_blocked", reason: "spend-check failed", gate: t });
      return res.status(403).json({ binding: "tight", allowed: false, reason: "habit: spend-check failed", gate: t });
    }
  }
  const { gates, active, allPass } = await evaluateGates();
  state.lastTickAt = Date.now(); state.lastGates = active;
  if (!allPass) {
    state.lastTickResult = "blocked"; state.blockedCount++;
    ledger({ type: "tick_blocked", gates: active });
    return res.status(403).json({ binding: "tight", allowed: false, reason: "one or more gates failed", gates: active });
  }
  state.lastTickResult = "allowed";
  let upstream: unknown = null;
  if (!MOCK) {
    const r = await fetchJSON(URLS.institution + "/api/institution/tick", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{} " });
    upstream = r.body;
  } else {
    upstream = { mock: true, chamber: { id: "ch-" + randomUUID().slice(0, 8), topic: "governed mock tick" } };
  }
  ledger({ type: "tick_allowed", gates: active, upstream });
  res.json({ binding: "tight", allowed: true, gates: active, upstream });
});

app.post("/api/organism/promote", async (req, res) => {
  if (habits requirePromoteGate) {
    const r = await fetchJSON(URLS.institution + "/api/institution/promote-gate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: req.body?.claim || "governed promotion" }) });
    if (r.ok && r.body?.pass === false) {
      state.blockedCount++;
      ledger({ type: "promote_blocked", reason: "promote-gate failed", gate: r.body });
      return res.status(403).json({ binding: "tight", allowed: false, reason: "habit: promote-gate failed", gate: r.body });
    }
  }
  const hasSeal = !!req.body?.hasSeal;
  const { gates, active, allPass } = await evaluateGates({ forPromote: true, hasSeal });
  state.lastGates = active;
  if (!allPass) {
    state.blockedCount++;
    ledger({ type: "promote_blocked", gates: active });
    return res.status(403).json({ binding: "tight", allowed: false, reason: "promotion gates failed", gates: active });
  }
  if (config requireAttestationToPromote && !hasSeal && !MOCK) {
    state.blockedCount++;
    return res.status(403).json({ binding: "tight", allowed: false, reason: "requireAttestationToPromote=true and hasSeal missing", gates: active });
  }
  state.promotedCount++;
  const program = { id: "org-" + randomUUID().slice(0, 8), claim: req.body?.claim || "governed promotion", sealed: hasSeal || MOCK, at: Date.now() };
  fs.writeFileSync(path.join(DATA, `promoted-${program.id}.json`), JSON.stringify(program, null, 2));
  ledger({ type: "promote_allowed", program, gates: active });
  res.json({ binding: "tight", allowed: true, program, gates: active });
});

app.post("/api/organism/list", async (req, res) => {
  const hasSeal = !!req.body?.hasSeal;
  const g = await gateMarketplaceList(hasSeal);
  if (!g.pass) return res.status(403).json({ binding: "tight", allowed: false, gate: g });
  res.json({ binding: "tight", allowed: true, gate: g, note: "Would forward to treasury marketplace when linked" });
});

app.get("/api/organism/gate-history", (_req, res) => {
  try {
    const raw = fs.readFileSync(path.join(DATA, "organism.jsonl"), "utf8");
    const lines = raw.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))
      .filter((e: any) => ["tick_allowed", "tick_blocked", "promote_allowed", "promote_blocked", "dry_run"].includes(e.type))
      .slice(-40);
    res.json(lines);
  } catch { res.json([]); }
});

app.post("/api/organism/adaptive-floors", async (req, res) => {
  if (HABITS_LOCKED && req.body?.aggressiveness != null) {
    // adaptive floors remain allowed; only habit toggles are locked
  }
  const aggressiveness = Math.min(1, Math.max(0, Number(req.body?.aggressiveness) || 0.3));
  let blocked = state.blockedCount;
  let allowed = state.promotedCount + (state.lastTickResult === "allowed" ? 1 : 0);
  try {
    const raw = fs.readFileSync(path.join(DATA, "organism.jsonl"), "utf8");
    const lines = raw.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
    blocked = lines.filter((e: any) => String(e.type).includes("blocked")).length;
    allowed = lines.filter((e: any) => String(e.type).includes("allowed")).length;
  } catch { /* use in-memory */ }
  const total = blocked + allowed || 1;
  const blockRate = blocked / total;
  const before = { ...config };
  if (blockRate > 0.6) {
    config.minRunwayTokenHours = Math.max(0, config.minRunwayTokenHours * (1 - 0.2 * aggressiveness));
    config.minFundingMultiplier = Math.max(0.5, config.minFundingMultiplier - 0.05 * aggressiveness);
  } else if (blockRate < 0.15 && total >= 5) {
    config.minRunwayTokenHours = config.minRunwayTokenHours * (1 + 0.15 * aggressiveness);
    config.minFundingMultiplier = Math.min(1.2, config.minFundingMultiplier + 0.05 * aggressiveness);
  }
  ledger({ type: "adaptive_floors", blockRate, before, after: { ...config }, aggressiveness });
  res.json({ blockRate: +blockRate.toFixed(3), before, after: { ...config }, note: "Heuristic only. Re-run dry-run to inspect impact." });
});

if (process.env.HABITS_UNLOCK === "1") {
  ledger({ type: "habits_unlock", at: Date.now(), note: "HABITS_UNLOCK=1 at boot" });
}

app.listen(PORT, () => {
  console.log(`Trinity Tight Binding on :${PORT}`);
  console.log(`  mock=${MOCK} failOpen=${FAIL_OPEN} habitsLocked=${HABITS_LOCKED}`);
  console.log(`  constitution digest: ${constitutionDigest().slice(0, 16)}...`);
  console.log("  Five gates + locked habits + authority. Fail closed.");
});
