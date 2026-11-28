# Trinity Tight Binding

One organism. Five gates. Three **locked** operational habits. Fail closed.

## Locked habits (default)

Unless `HABITS_UNLOCK=1`:

1. **Dry-run before tick** — cannot disable; tick needs fresh wouldAllow dry-run
2. **Spend-check** — cannot disable via API
3. **Promote-gate** — cannot disable via API

See [HABITS.md](./HABITS.md).

## Run

```bash
cd backend && npm install && MOCK=1 npm run dev
curl -X POST localhost:4211/api/organism/dry-run
curl -X POST localhost:4211/api/organism/tick
curl localhost:4211/api/organism/habits
```

## Gates

Treasury · Portfolio · Federation · Attestation · Marketplace
