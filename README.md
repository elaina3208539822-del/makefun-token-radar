[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/elaina3208539822-del/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/elaina3208539822-del/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

Entry for make.fun bounty `token-radar-01` ("Build the best token launch radar").

Reads the sealed DefiLlama snapshot (`/input/snapshot.json`), ranks 226 protocols that record no
token (all 40 watchlist protocols plus early pre-token protocols below the $50M floor) by implied
launch value, and writes a static dashboard with a board, per-protocol detail views, filters and
farm plans. No network at runtime; Node 22 standard library only.

## Model (radar-2-category-calibrated)

`implied = TVL × category multiple × growth × maturity × chain breadth`

- Category multiples are medians of live-token mcap/TVL in the same snapshot, winsorised to
  [0.01, 3], shrunk toward the global median (weight n/(n+10)) and clamped to [0.02, 0.65].
- Growth: 7-day TVL change clamped to [-60%, +120%], weight 0.5.
- Maturity: 0.6–1.0 by days tracked on DefiLlama (unknown age = 365 days).
- Chain breadth: +3% per extra chain, capped at +15%.
- Confidence (0–100) reflects comp count, age and data completeness.

## Run

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
# then open out/dashboard/index.html
```

Outputs `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/`, `out/dossier.json`
(via `vendor/makefun-board.ts`).

Implied values are this entry's model output, not financial advice and not a prediction that any
protocol will launch a token. "Records no token" means the snapshot carries no mcap, CoinGecko id
or symbol.
