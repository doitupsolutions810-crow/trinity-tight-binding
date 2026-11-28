# Operational habits (locked by default)

Core refusal rules are **on** and **locked**. `POST /configure` cannot turn them off unless the process was started with `HABITS_UNLOCK=1`.

| Habit | Default | Locked |
|-------|---------|--------|
| `requireDryRunBeforeTick` | true | yes |
| `requireSpendCheck` | true | yes |
| `requirePromoteGate` | true | yes |

## Meaning

**Tick without a fresh successful dry-run stays impossible** under normal operation.

```bash
# Always required first (within 60s, wouldAllow=true)
curl -X POST localhost:4211/api/organism/dry-run

curl localhost:4211/api/organism/habits
# habitsLocked: true

curl -X POST localhost:4211/api/organism/tick

# This is rejected while locked:
curl -X POST localhost:4211/api/organism/configure \
  -H 'content-type: application/json' \
  -d '{"requireDryRunBeforeTick":false}'
# -> rejected: ["requireDryRunBeforeTick"]
```

## Deliberate unlock only

```bash
HABITS_UNLOCK=1 MOCK=1 npm run dev
# now /configure may disable habits — you chose that consciously
```

Institutional constraint: casual bypass is not available. Unlock is an environment-level decision, not a chat-time toggle.
