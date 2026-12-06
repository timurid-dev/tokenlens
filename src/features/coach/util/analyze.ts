import { type Candle, type EntryContext, entryContexts, type PoolMeta } from './entry.ts'
import { costliestHabit, findInsights, group, type Insight, scored } from './insights.ts'
import { type Outcome, outcomes } from './outcome.ts'
import { buildPositions, type Position } from './positions.ts'
import { toLegs, type Trade } from './trades.ts'

export const MAX_TRADES = 1000
export const MAX_ENRICHED = 60
export const BOT_TRADES_PER_DAY = 50

export interface AnalysisInput {
  trades: Trade[]
  pools: Record<string, PoolMeta>
  candles: Record<string, Candle[]>
  prices: Record<string, number>
  tags: Record<string, string[]>
  tzOffsetMin: number
  now: number
}

export interface Analysis {
  trades: number
  firstT: number | null
  lastT: number | null
  activeDays: number
  tradesPerDay: number
  botLike: boolean
  positions: Position[]
  ctx: Record<string, EntryContext>
  outcomes: Record<string, Outcome>
  closed: number
  open: number
  settled: number
  unpriced: number
  unmatchedSells: number
  unmatchedSellUsd: number
  insights: Insight[]
  habit: Insight | null
  wins: number
  winRate: number | null
  pnl: number
}

export function positionsOf(trades: Trade[]): Position[] {
  return [...buildPositions(toLegs(trades)).positions].sort((a, b) => b.openT - a.openT)
}

export function positionsToEnrich(trades: Trade[]): Position[] {
  return positionsOf(trades).slice(0, MAX_ENRICHED)
}

export function openMints(trades: Trade[]): string[] {
  return [
    ...new Set(
      positionsOf(trades)
        .filter((p) => p.status === 'open')
        .map((p) => p.mint),
    ),
  ]
}

export function analyze(input: AnalysisInput): Analysis {
  const book = buildPositions(toLegs(input.trades))
  const positions = [...book.positions].sort((a, b) => b.openT - a.openT)
  const ctx = entryContexts(positions, input.pools, input.candles, input.tzOffsetMin)
  const outs = outcomes(positions, input.prices, input.now)
  const items = scored(positions, ctx, outs)
  const insights = findInsights(items, input.tags)
  const all = group(items)
  const days = new Set(input.trades.map((t) => Math.floor(t.t / 86400)))
  const times = input.trades.map((t) => t.t)
  const tradesPerDay = days.size ? input.trades.length / days.size : 0
  const open = positions.filter((p) => p.status === 'open')
  return {
    trades: input.trades.length,
    firstT: times.length ? Math.min(...times) : null,
    lastT: times.length ? Math.max(...times) : null,
    activeDays: days.size,
    tradesPerDay,
    botLike: tradesPerDay > BOT_TRADES_PER_DAY,
    positions,
    ctx,
    outcomes: outs,
    closed: positions.length - open.length,
    open: open.length,
    settled: items.length,
    unpriced: open.filter((p) => outs[p.id].pnlUsd === null).length,
    unmatchedSells: book.unmatchedSells,
    unmatchedSellUsd: book.unmatchedSellUsd,
    insights,
    habit: costliestHabit(insights),
    wins: all.wins,
    winRate: items.length ? all.winRate : null,
    pnl: all.pnl,
  }
}
