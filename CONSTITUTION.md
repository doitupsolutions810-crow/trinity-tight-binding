# Constitutional policy (tight binding)

Exportable refusal policy with a digest peers can compare.

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/organism/constitution` | Full policy + SHA-256 digest |
| POST | `/api/organism/constitution/compare` | Compare remote digest/habits to local |
| GET | `/api/organism/unlock-audit` | Ledger of unlock/configure events |
| GET | `/api/organism/habits` | Live habit state + lock flag |

## Version

`trinity-tight-habits-v1` — locked dry-run, spend-check, promote-gate + gate floors.

## Peer check

```bash
# Node A
curl -s localhost:4211/api/organism/constitution > /tmp/a.json

# Node B
curl -s localhost:4212/api/organism/constitution/compare \
  -H 'content-type: application/json' \
  -d @/tmp/a.json
```

`match: true` means the same constitutional digest — comparable refusal policy under audit.

## Unlock is exceptional

Starting with `HABITS_UNLOCK=1` writes a `habits_unlock` ledger event at boot. That is intentional friction: unlock is visible history, not a silent flag.
