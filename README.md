# cbBTC 24h Momentum-Breakout Bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Andy74453533/makefun-btc-race-24h-20261201/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Andy74453533/makefun-btc-race-24h-20261201/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)

A long-only trading bot for the [make.fun bounty "Race a BTC trading bot live for 24 hours"](https://make.fun/bounty/btc-race-24h-20261201-1800). It trades Coinbase Wrapped BTC (cbBTC) against USDC on 1-minute on-chain bars, starting with 1,000 USDC of paper money.

## Strategy

On 1-minute bars BTC is mostly noise (per-minute standard deviation ~7 bps) while a
full round trip costs ~26 bps in fees, slippage and price impact, so fast crossovers
whipsaw. This bot only trades when the market proves a real trend:

- **Entry** — a 2-hour Donchian breakout: the close rises above the highest close of
  the previous 120 bars, confirmed by a 120-bar return above +0.1%.
- **Exit** — a 1% trailing stop below the highest close since entry, or a 2% hard
  stop below the entry close. Winners run; losers are cut quickly.
- **Discipline** — no new entries in the final 60 bars of the window (a trade opened
  there cannot earn back its round-trip cost before the forced flatten), full equity
  on every entry, one open position at most.

## Dev-window result (local grade, `grade-local --driver process`)

- **Net PnL: +$36.78 USDC** (dev gate: must be above $0)
- Trades: 2 · Max drawdown: 1.22% · Return: +3.68%

## Run

The bot speaks `agent-fun/bars-replay/v1` on stdin/stdout (see the kit's
`protocol.schema.json`) and runs on Node 22 with no dependencies beyond the
vendored SDK shim:

```sh
node main.ts
```

`main.ts` is the entrypoint; `vendor/makefun-bars.ts` is a byte-identical copy of
the kit's SDK shim. The bot is deterministic: it reads only the bars the harness
sends, never the clock, the environment, or randomness.

## License

MIT — see [LICENSE](LICENSE).
