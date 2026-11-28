# Operational habits (locked by default)

Core refusal rules are **on** and **locked** unless `HABITS_UNLOCK=1`.

| Habit | Locked |
|-------|--------|
| `requireDryRunBeforeTick` | yes |
| `requireSpendCheck` | yes |
| `requirePromoteGate` | yes |

Tick without a fresh successful dry-run stays impossible under normal operation.

See [CONSTITUTION.md](./CONSTITUTION.md) for exportable digests and peer compare.

```bash
curl -X POST localhost:4211/api/organism/dry-run
curl -X POST localhost:4211/api/organism/tick
curl localhost:4211/api/organism/constitution
curl localhost:4211/api/organism/unlock-audit
```
