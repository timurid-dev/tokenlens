export interface Trade {
  t: number
  kind: 'buy' | 'sell'
  pool: string
  dex: string | null
  inMint: string
  outMint: string
  inAmount: number | null
  outAmount: number | null
  inPrice: number | null
  outPrice: number | null
  usd: number | null
  tx: string
}

export interface Leg {
  t: number
  mint: string
  side: 'buy' | 'sell'
  tokens: number
  usd: number
  pool: string
  tx: string
}

export const SOL_MINT = 'So11111111111111111111111111111111111111112'

export const CASH_MINTS = new Set([
  SOL_MINT,
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB',
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo',
  'HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr',
  'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So',
  'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
  'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1',
  'jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v',
  '5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm',
  '7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj',
  'he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A',
])

export function isCash(mint: string): boolean {
  return CASH_MINTS.has(mint)
}

interface TxMint {
  t: number
  pool: string
  buyTokens: number
  buyUsd: number
  sellTokens: number
  sellUsd: number
}

export function toLegs(trades: Trade[]): Leg[] {
  const byTx = new Map<string, Map<string, TxMint>>()
  const seen = new Set<string>()
  for (const tr of trades) {
    const key = `${tr.tx}:${tr.pool}:${tr.inMint}:${tr.outMint}:${tr.inAmount}`
    if (seen.has(key)) continue
    seen.add(key)
    const usd = tr.usd ?? (tr.inAmount != null && tr.inPrice != null ? tr.inAmount * tr.inPrice : null)
    if (usd === null || !(usd > 0)) continue
    let mints = byTx.get(tr.tx)
    if (!mints) {
      mints = new Map()
      byTx.set(tr.tx, mints)
    }
    const touch = (mint: string) => {
      let m = mints.get(mint)
      if (!m) {
        m = { t: tr.t, pool: tr.pool, buyTokens: 0, buyUsd: 0, sellTokens: 0, sellUsd: 0 }
        mints.set(mint, m)
      }
      return m
    }
    if (!isCash(tr.outMint) && tr.outAmount != null && tr.outAmount > 0) {
      const m = touch(tr.outMint)
      m.buyTokens += tr.outAmount
      m.buyUsd += usd
    }
    if (!isCash(tr.inMint) && tr.inAmount != null && tr.inAmount > 0) {
      const m = touch(tr.inMint)
      m.sellTokens += tr.inAmount
      m.sellUsd += usd
    }
  }

  const legs: Leg[] = []
  for (const [tx, mints] of byTx) {
    for (const [mint, m] of mints) {
      const net = m.buyTokens - m.sellTokens
      const gross = Math.max(m.buyTokens, m.sellTokens)
      if (Math.abs(net) <= gross * 0.01) continue
      if (net > 0) {
        const usd = m.sellTokens > 0 ? m.buyUsd * (net / m.buyTokens) : m.buyUsd
        legs.push({ t: m.t, mint, side: 'buy', tokens: net, usd, pool: m.pool, tx })
      } else {
        const usd = m.buyTokens > 0 ? m.sellUsd * (-net / m.sellTokens) : m.sellUsd
        legs.push({ t: m.t, mint, side: 'sell', tokens: -net, usd, pool: m.pool, tx })
      }
    }
  }
  return legs.sort((a, b) => a.t - b.t || (a.side === b.side ? 0 : a.side === 'buy' ? -1 : 1))
}
