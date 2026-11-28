# Operational habits (tight binding)

These are policy, not new modules. Defaults are **on**.

| Habit | Default | Effect |
|-------|---------|--------|
| `requireDryRunBeforeTick` | true | `POST /tick` needs a fresh (`<=60s`) dry-run with `wouldAllow=true` |
| `requireSpendCheck` | true | Tick calls treasury `/api/treasury/spend-check` (or MOCK pass) |
| `requirePromoteGate` | true | Promote calls institution `/api/institution/promote-gate` when a title/claim is provided |

## Flow

```bash
# 1) Inspect
curl -X POST localhost:4211/api/organism/dry-run
curl localhost:4211/api/organism/habits

# 2) Commit only if habits + gates clear
curl -X POST localhost:4211/api/organism/tick

# 3) Optional: relax a habit
curl -X POST localhost:4211/api/organism/configure \
  -H 'content-type: application/json' \
  -d '{"requireDryRunBeforeTick":false}'
```

Fail closed. Habits block before gates when dry-run is stale or spend-check fails.
