import type { Leg } from './trades.ts'

export interface Position {
  id: string
  mint: string
  pool: string
  openTx: string
  openT: number
  closeT: number | null
  lastT: number
  buys: number
  sells: number
  boughtTokens: number
  soldTokens: number
  heldTokens: number
  buyUsd: number
  sellUsd: number
  firstBuyUsd: number
  entryPrice: number
  realizedUsd: number
  costHeldUsd: number
  status: 'closed' | 'open'
}

export interface PositionBook {
  positions: Position[]
  unmatchedSells: number
  unmatchedSellUsd: number
}

const DUST = 0.01

export function buildPositions(legs: Leg[]): PositionBook {
  const current = new Map<string, Position>()
  const positions: Position[] = []
  let unmatchedSells = 0
  let unmatchedSellUsd = 0

  for (const leg of legs) {
    let p = current.get(leg.mint)
    if (leg.side === 'buy') {
      if (!p) {
        p = {
          id: `${leg.mint}:${leg.t}`,
          mint: leg.mint,
          pool: leg.pool,
          openTx: leg.tx,
          openT: leg.t,
          closeT: null,
          lastT: leg.t,
          buys: 0,
          sells: 0,
          boughtTokens: 0,
          soldTokens: 0,
          heldTokens: 0,
          buyUsd: 0,
          sellUsd: 0,
          firstBuyUsd: leg.usd,
          entryPrice: leg.usd / leg.tokens,
          realizedUsd: 0,
          costHeldUsd: 0,
          status: 'open',
        }
        current.set(leg.mint, p)
        positions.push(p)
      }
      p.buys += 1
      p.boughtTokens += leg.tokens
      p.heldTokens += leg.tokens
      p.buyUsd += leg.usd
      p.costHeldUsd += leg.usd
      p.lastT = leg.t
      continue
    }

    if (!p || p.heldTokens <= 0) {
      unmatchedSells += 1
      unmatchedSellUsd += leg.usd
      continue
    }
    const sold = Math.min(leg.tokens, p.heldTokens)
    const usd = leg.usd * (sold / leg.tokens)
    if (sold < leg.tokens * 0.999) {
      unmatchedSells += 1
      unmatchedSellUsd += leg.usd - usd
    }
    const cost = p.costHeldUsd * (sold / p.heldTokens)
    p.sells += 1
    p.soldTokens += sold
    p.sellUsd += usd
    p.realizedUsd += usd - cost
    p.costHeldUsd -= cost
    p.heldTokens -= sold
    p.lastT = leg.t
    if (p.heldTokens <= p.boughtTokens * DUST) {
      p.realizedUsd -= p.costHeldUsd
      p.costHeldUsd = 0
      p.heldTokens = 0
      p.status = 'closed'
      p.closeT = leg.t
      current.delete(leg.mint)
    }
  }

  return { positions, unmatchedSells, unmatchedSellUsd }
}

export function returnPct(p: Position): number {
  return p.buyUsd > 0 ? (p.realizedUsd / p.buyUsd) * 100 : 0
}

export function openValue(p: Position, price: number | undefined): number | null {
  if (p.status !== 'open' || price === undefined || !(price >= 0)) return null
  return p.heldTokens * price
}
