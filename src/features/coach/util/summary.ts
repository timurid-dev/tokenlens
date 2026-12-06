import { isCash } from './trades.ts'

export interface PnlToken {
  mint: string
  symbol: string
  name: string
  decimals: number | null
  realized: number | null
  unrealized: number | null
  avgBuy: number | null
  avgSell: number | null
  buys: number
  sells: number
  buyUsd: number | null
  sellUsd: number | null
}

export interface WalletPnl {
  realized: number | null
  unrealized: number | null
  totalTokens: number
  tokens: PnlToken[]
}

export interface PnlSummary {
  tokens: number
  listed: number
  sold: number
  winners: number
  losers: number
  winRate: number | null
  realized: number
  unrealized: number
  best: PnlToken | null
  worst: PnlToken | null
}

export function summarizePnl(pnl: WalletPnl): PnlSummary {
  const traded = pnl.tokens.filter((t) => !isCash(t.mint) && t.buys > 0)
  const sold = traded.filter((t) => t.sells > 0 && t.realized !== null)
  const winners = sold.filter((t) => (t.realized as number) > 0)
  const losers = sold.filter((t) => (t.realized as number) < 0)
  const byRealized = [...sold].sort((a, b) => (b.realized as number) - (a.realized as number))
  return {
    tokens: pnl.totalTokens,
    listed: traded.length,
    sold: sold.length,
    winners: winners.length,
    losers: losers.length,
    winRate: sold.length ? winners.length / sold.length : null,
    realized: sold.reduce((s, t) => s + (t.realized as number), 0),
    unrealized: traded.reduce((s, t) => s + (t.unrealized ?? 0), 0),
    best: byRealized.length && (byRealized[0].realized as number) > 0 ? byRealized[0] : null,
    worst:
      byRealized.length && (byRealized[byRealized.length - 1].realized as number) < 0
        ? byRealized[byRealized.length - 1]
        : null,
  }
}

export function symbolMap(pnl: WalletPnl | null | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const t of pnl?.tokens ?? []) if (t.symbol) out[t.mint] = t.symbol
  return out
}
