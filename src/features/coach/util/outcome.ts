import type { Position } from './positions.ts'

export const SETTLE_SEC = 86400

export interface Outcome {
  pnlUsd: number | null
  valueUsd: number | null
  returnPct: number | null
  settled: boolean
  holdSec: number
}

export function outcome(p: Position, price: number | undefined, now: number): Outcome {
  if (p.status === 'closed') {
    const holdSec = (p.closeT ?? p.lastT) - p.openT
    return {
      pnlUsd: p.realizedUsd,
      valueUsd: 0,
      returnPct: p.buyUsd > 0 ? (p.realizedUsd / p.buyUsd) * 100 : null,
      settled: true,
      holdSec,
    }
  }
  const holdSec = Math.max(0, now - p.openT)
  if (price === undefined || !(price >= 0))
    return { pnlUsd: null, valueUsd: null, returnPct: null, settled: false, holdSec }
  const valueUsd = p.heldTokens * price
  const pnlUsd = p.realizedUsd + valueUsd - p.costHeldUsd
  return {
    pnlUsd,
    valueUsd,
    returnPct: p.buyUsd > 0 ? (pnlUsd / p.buyUsd) * 100 : null,
    settled: holdSec >= SETTLE_SEC,
    holdSec,
  }
}

export function outcomes(positions: Position[], prices: Record<string, number>, now: number): Record<string, Outcome> {
  const out: Record<string, Outcome> = {}
  for (const p of positions) out[p.id] = outcome(p, prices[p.mint], now)
  return out
}
