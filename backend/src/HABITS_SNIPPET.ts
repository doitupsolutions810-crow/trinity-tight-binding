/**
 * Habits wiring reference (full server is backend/src/index.ts in monorepo).
 * Defaults: requireDryRunBeforeTick=true, requireSpendCheck=true, requirePromoteGate=true
 *
 * Flow:
 *   POST /api/organism/dry-run  -> sets lastDryRunAt + lastDryRunWouldAllow
 *   POST /api/organism/tick     -> fails if dry-run stale/false OR spend-check fails OR gates fail
 *   POST /api/organism/promote  -> fails if promote-gate rejects title OR seal missing
 *   GET  /api/organism/habits   -> inspect policy + dry-run freshness
 *
 * Configure:
 *   POST /api/organism/configure { requireDryRunBeforeTick, requireSpendCheck, requirePromoteGate }
 */

export const HABIT_DEFAULTS = {
  requireDryRunBeforeTick: true,
  requireSpendCheck: true,
  requirePromoteGate: true,
  dryRunMaxAgeMs: 60_000,
  defaultSpendStance: "revisit",
  defaultSpendCostTokenHours: 0.001,
};
