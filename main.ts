// cbBTC 24h momentum-breakout bot — long only, one asset (CBBTC/USDC, 1-minute bars).
//
// Idea: on 1-minute bars BTC is mostly noise (per-minute sd ~7 bps) while a full
// round trip costs ~26 bps, so fast crossovers whipsaw. This bot only trades when
// the market proves a real trend: a 2-hour Donchian breakout (close above the
// highest close of the previous 120 bars) confirmed by a positive 120-bar return.
// Once in, it rides the trend with a 1% trailing stop below the highest close
// since entry, plus a 2% hard stop below its entry close. There is deliberately
// no momentum-reversal exit: the same 120-bar return that confirms entries is
// too noisy to exit on — on the dev window it only added whipsaw trades (6
// trades / +$27.9 in simulation vs 2 trades / +$38.1 without it) at the same
// drawdown, while the trailing stop already caps the downside. No new entries
//
// Entry (on a bar's close, filled at the next bar's open):
//   close > max(close[i-120 .. i-1]) AND close / close[i-120] - 1 > 0.1%
// Exit (whole position, re-checked every bar while held):
//   close < peakSinceEntry * 0.99  (1% trailing stop), OR
//   close < entryClose * 0.98  (2% hard stop)

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 120; // bars in the breakout / momentum window (2 hours)
const ENTRY_MOMENTUM = 0.001; // 120-bar return must exceed +0.1% to enter
const TRAIL_STOP = 0.01; // 1% trailing stop below the peak close since entry
const HARD_STOP = 0.02; // 2% hard stop below the entry close
const NO_ENTRY_TAIL = 60; // no new entries in the final 60 bars of the window
const MAX_SLIPPAGE_BPS = 100; // 1% past the close the order was decided on

// Rolling closes, oldest first, capped at LOOKBACK + 1 entries.
const closes: number[] = [];
let entryClose = 0; // close at which the current position was signalled
let peakClose = 0; // highest close seen since entry
let barsSeen = 0;

function pushClose(bar: Bar): void {
  closes.push(Number(bar.c));
  if (closes.length > LOOKBACK + 1) closes.shift();
  barsSeen++;
}

function trailingReturn(): number | null {
  if (closes.length < LOOKBACK + 1) return null;
  const old = closes[0];
  return closes[closes.length - 1] / old - 1;
}

function breakoutHigh(): number | null {
  if (closes.length < LOOKBACK + 1) return null;
  let hi = -Infinity;
  for (let i = 0; i < LOOKBACK; i++) if (closes[i] > hi) hi = closes[i];
  return hi;
}

await runBars({
  onBatch(state: BarsState, batch) {
    for (const bar of batch.bars) pushClose(bar);
    if (state.warmingUp) return [];
    const fresh = batch.bars.some((b) => b.symbol === 'CBBTC');
    if (!fresh) return [];

    const { caps, fees } = state.hello;
    const held = state.positions.get('CBBTC');
    const close = Number(state.close('CBBTC'));
    const mom = trailingReturn();
    const orders: (SellInput | BuyInput)[] = [];

    if (held !== undefined) {
      if (close > peakClose) peakClose = close;
      const trailHit = close < peakClose * (1 - TRAIL_STOP);
      const hardHit = close < entryClose * (1 - HARD_STOP);
      if (trailHit || hardHit) {
        orders.push({ side: 'sell', symbol: 'CBBTC', qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
      return orders;
    }

    // Flat: look for a confirmed breakout entry.
    const hi = breakoutHigh();
    const tail = barsSeen >= 1440 - NO_ENTRY_TAIL;
    if (mom !== null && hi !== null && !tail && close > hi && mom > ENTRY_MOMENTUM) {
      const stake = state.equity < state.cash ? state.equity : state.cash;
      const byWeight = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
      let slice = stake < byWeight ? stake : byWeight;
      if (slice >= BigInt(fees.min_notional_quote_units) && slice > 0n) {
        orders.push({ side: 'buy', symbol: 'CBBTC', notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS });
        entryClose = close;
        peakClose = close;
      }
    }
    return orders;
  },
});
