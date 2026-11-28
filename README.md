# Trinity Tight Binding

One organism. Five gates. **Three operational habits.** Fail closed.

## Habits (default on)

1. **Dry-run before tick** — must `POST /api/organism/dry-run` (fresh, wouldAllow) before tick
2. **Spend-check** — treasury envelope must clear
3. **Promote-gate** — institution quality gate on claim title when promoting

See [HABITS.md](./HABITS.md).

## Run

```bash
cd backend && npm install && MOCK=1 npm run dev
# :4211

curl -X POST localhost:4211/api/organism/dry-run
curl -X POST localhost:4211/api/organism/tick
curl localhost:4211/api/organism/habits
```

## Gates

Treasury runway · Portfolio multiplier · Federation refutation · Attestation seal · Marketplace sealed-only
