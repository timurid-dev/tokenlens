import type { Position } from './positions.ts'

export interface PoolMeta {
  address: string
  name: string
  created: number | null
  base: string | null
  quote: string | null
}

export type Candle = [number, number, number, number, number, number]

export interface EntryContext {
  poolAgeH: number | null
  runUpPct: number | null
  runUpSinceLaunch: boolean
  sizeUsd: number
  hour: number
  afterLoss: boolean
}

export const COOLDOWN_MIN = 30
const DAY = 86400

export function poolAgeAt(pool: PoolMeta | undefined, t: number): number | null {
  if (!pool || pool.created === null || pool.created > t) return null
  return (t - pool.created) / 3600
}

export function runUp(
  candles: Candle[] | undefined,
  openT: number,
  entryPrice: number,
): { pct: number | null; sinceLaunch: boolean } {
  if (!candles || candles.length === 0 || !(entryPrice > 0)) return { pct: null, sinceLaunch: false }
  const start = openT - DAY
  const window = candles.filter((c) => c[0] + 3600 > start && c[0] < openT).sort((a, b) => a[0] - b[0])
  if (window.length === 0) return { pct: null, sinceLaunch: false }
  const ref = window[0][1]
  if (!(ref > 0)) return { pct: null, sinceLaunch: false }
  return { pct: (entryPrice / ref - 1) * 100, sinceLaunch: window[0][0] > start + 3600 }
}

export function localHour(t: number, tzOffsetMin: number): number {
  return new Date((t + tzOffsetMin * 60) * 1000).getUTCHours()
}

export function entryContexts(
  positions: Position[],
  pools: Record<string, PoolMeta>,
  candles: Record<string, Candle[]>,
  tzOffsetMin: number,
): Record<string, EntryContext> {
  const lossCloses = positions
    .filter((p) => p.status === 'closed' && p.closeT !== null && p.realizedUsd < 0)
    .map((p) => ({ id: p.id, t: p.closeT as number }))
  const out: Record<string, EntryContext> = {}
  for (const p of positions) {
    const r = runUp(candles[p.id], p.openT, p.entryPrice)
    out[p.id] = {
      poolAgeH: poolAgeAt(pools[p.pool], p.openT),
      runUpPct: r.pct,
      runUpSinceLaunch: r.sinceLaunch,
      sizeUsd: p.buyUsd,
      hour: localHour(p.openT, tzOffsetMin),
      afterLoss: lossCloses.some((l) => l.id !== p.id && l.t <= p.openT && p.openT - l.t <= COOLDOWN_MIN * 60),
    }
  }
  return out
}
