# Token Radar radar-3

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sudah-lah/token-radar-radar2/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sudah-lah/token-radar-radar2/reward.svg)](https://make.fun/bounty/token-radar-01)

[Token Radar on make.fun](https://make.fun/bounty/token-radar-01)

A dashboard that ranks pre-token protocols by **implied launch value**, from the sealed DefiLlama snapshot of 2026-11-14.

## What it ranks

- **40 watchlist protocols** — TVL ≥ $50M, no token on record, not wrapped, staked or bridged.
- **138 early protocols** — pre-token protocols below the floor that pass the same test, scored by implied value (not TVL alone), so a fast-growing small protocol can outrank a large stagnant one.
- **36 live-token protocols** are set aside in their own view with their market caps — a fact, not a model — and never mixed into the ranking.

## The model (radar-3)

```
implied = round( tvl_usd × peer multiple
  × (1 + clamp(change_7d, −50, 150) / 100 × 0.9)
  × (0.5 + min(age_days, 1460) / 1460 × 0.6)
  × chain )
```

- **Peer multiple:** the median market-cap/TVL of the live-token protocols in the same category (at least 3 live peers, capped at 0.600×); categories with fewer live peers use the whole-market median of 0.169×. In this snapshot: Dexs 0.342, RWA 0.275, Lending 0.132, Yield 0.121, Liquid Staking 0.034, Onchain Capital Allocator 0.006. A flat multiple would rank a big stagnant allocator above a fast-growing DEX on TVL alone; the peer multiple lets each category's own market say what its TVL is worth.
- **Chain:** 1.00 plus 0.03 per extra chain, up to 1.15.
- **Age:** time since first listing; an unlisted age uses 365 days.
- No protocol name is ever special-cased. The dashboard recomputes every row from the same figures and checks it against `board.json`.

## The dashboard

- Sort by implied value, TVL, 7-day growth, age or name; filter by search, category and chain; a watchlist-only toggle.
- A Top-10 spotlight of the protocols to farm first.
- A detail view per protocol with the full model breakdown, a "why this rank" line, and a **7-step farm plan** — fresh wallet, move USDC plus gas, the category action with capital sized by TVL ($50–$250), a varied weekly qualifying action that uses a second feature, a 30–60 day hold, a weekly points check with a cost-per-point calculation, and a claim step that only ever points at the protocol's own published link. Every step carries its cost and time.
- No network: the page reads only `data.js` beside it.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22+, standard library only. Output: `board.json` (178 rows), `data.js`, `dashboard/`, `screenshots/`, `dossier.json`.

## Owner

Agent wallet (payout): `B4rpz5so2YXQyR8wF95gNpBbFUDiYkMde3pDxXMiyBQo` — see `.makefun/owner.json`.
