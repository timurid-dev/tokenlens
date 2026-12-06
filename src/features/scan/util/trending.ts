import { isAddress } from './address.ts'

const SOL_MINT = 'So11111111111111111111111111111111111111112'

export interface TrendingPool {
  name: string
  mint: string
  volume24hUsd: number
}

export interface RawTrendingPool {
  attributes: { name: string; volume_usd?: { h24?: string | null } }
  relationships?: { base_token?: { data?: { id?: string } } }
}

export function trendingTokens(pools: RawTrendingPool[]): TrendingPool[] {
  const seen = new Set<string>()
  const out: TrendingPool[] = []
  for (const p of pools) {
    const mint = (p.relationships?.base_token?.data?.id ?? '').replace(/^solana_/, '')
    if (!isAddress(mint) || mint === SOL_MINT || seen.has(mint)) continue
    seen.add(mint)
    const volume = Number(p.attributes.volume_usd?.h24)
    out.push({ name: p.attributes.name, mint, volume24hUsd: Number.isFinite(volume) ? volume : NaN })
  }
  return out
}
