# Trinity Tight Binding

One organism. Five rules. A chamber may not proceed unless Treasury has runway, Portfolio has not flagged the lineage, Federation has not parked the claim, and Attestation (when required) can seal.

## Stance

Tight binding is selection pressure made explicit. Subsystems are no longer optional opinions — they are gates. Prefer this when the goal is a governed research loop rather than five independent tools.

## The five rules

1. **Treasury gate** — Institution may not tick if runway is below threshold
2. **Portfolio gate** — may not mark `pursue` if last adversarial audit failed or multiplier < floor
3. **Federation gate** — may not adopt a remote program that local Attestation has refuted
4. **Attestation gate** — may not seal without Portfolio multiplier ≥ floor (when portfolio is reachable)
5. **Marketplace gate** — may not list what Attestation has not sealed

If an upstream service is unreachable, the organism **fails closed** on that gate (blocks), unless `FAIL_OPEN=1` is set for development.

## Run

```bash
cd backend && npm install && MOCK=1 npm run dev
# :4211

curl localhost:4211/api/organism/gates
curl -X POST localhost:4211/api/organism/tick
```

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/organism/gates` | Current gate state + last decisions |
| POST | `/api/organism/tick` | Attempt one governed research step |
| POST | `/api/organism/promote` | Promote only if all gates pass |
| GET | `/api/organism/status` | Full organism status |
| POST | `/api/organism/configure` | Set floors / thresholds |

MOCK mode simulates gate inputs so the organism is testable without the five services running.
