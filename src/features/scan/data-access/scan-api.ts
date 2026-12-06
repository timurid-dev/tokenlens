import { extractAddress, isAddress } from '@/features/scan/util/address'
import type { ExitQuote, PoolInput, TokenInfoInput } from '@/features/scan/util/assess'

export const PROXY_URL = process.env.EXPO_PUBLIC_PROXY_URL ?? 'https://tokenlens-proxy.tokenlens-proxy.workers.dev'
const JUPITER_URL = 'https://lite-api.jup.ag/swap/v1'
export const SOL_MINT = 'So11111111111111111111111111111111111111112'

export interface TokenInfo extends TokenInfoInput {
  address: string
  name: string
  symbol: string
  decimals: number
  image_url?: string | null
  coingecko_coin_id?: string | null
  websites?: string[]
  twitter_handle?: string | null
  telegram_handle?: string | null
  gt_verified?: boolean
}

export interface PoolView extends PoolInput {
  address: string
  priceUsd: number | null
  fdvUsd: number | null
  marketCapUsd: number | null
}

export interface Holder {
  rank: number
  address: string
  label: string | null
  percentage: number
  valueUsd: number
}

export interface Trade {
  t: string
  kind: 'buy' | 'sell'
  usd: number
  wallet: string
  tx: string
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export function isMint(value: string): boolean {
  return isAddress(value)
}

export function extractMint(text: string): string | null {
  return extractAddress(text, 'token')
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${PROXY_URL}${path}`, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new ApiError(`Request failed (${res.status})`, res.status)
  return (await res.json()) as T
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : NaN
}

function numOrNull(v: unknown): number | null {
  const n = num(v)
  return Number.isFinite(n) ? n : null
}

export async function fetchTokenInfo(mint: string): Promise<TokenInfo> {
  const body = await getJson<{ data: { attributes: TokenInfo } }>(`/token/${mint}/info`)
  return body.data.attributes
}

interface RawPool {
  attributes: {
    address: string
    name: string
    pool_created_at: string | null
    reserve_in_usd: string
    base_token_price_usd: string | null
    fdv_usd: string | null
    market_cap_usd: string | null
    volume_usd: { h24: string }
    price_change_percentage: { h24: string | null }
    transactions: { h1: { buys: number; sells: number; buyers: number; sellers: number } }
  }
  relationships?: { base_token?: { data?: { id?: string } }; dex?: { data?: { id?: string } } }
}

export async function fetchPools(mint: string): Promise<PoolView[]> {
  const body = await getJson<{ data: RawPool[] }>(`/token/${mint}/pools`)
  return body.data.map((p) => {
    const a = p.attributes
    const isBase = p.relationships?.base_token?.data?.id === `solana_${mint}`
    return {
      address: a.address,
      name: a.name,
      dex: p.relationships?.dex?.data?.id ?? null,
      reserveUsd: num(a.reserve_in_usd),
      createdAt: a.pool_created_at,
      volume24hUsd: num(a.volume_usd?.h24),
      priceChange24h: isBase ? numOrNull(a.price_change_percentage?.h24) : null,
      h1: {
        buys: a.transactions?.h1?.buys ?? 0,
        sells: a.transactions?.h1?.sells ?? 0,
        buyers: a.transactions?.h1?.buyers ?? 0,
        sellers: a.transactions?.h1?.sellers ?? 0,
      },
      priceUsd: isBase ? numOrNull(a.base_token_price_usd) : null,
      fdvUsd: isBase ? numOrNull(a.fdv_usd) : null,
      marketCapUsd: isBase ? numOrNull(a.market_cap_usd) : null,
    }
  })
}

export async function fetchHolders(mint: string): Promise<Holder[]> {
  const body = await getJson<{
    data: {
      attributes: {
        holders: { rank: number; address: string; label: string | null; percentage: string; value: string }[]
      }
    }
  }>(`/token/${mint}/holders`)
  return body.data.attributes.holders.map((h) => ({
    rank: h.rank,
    address: h.address,
    label: h.label,
    percentage: num(h.percentage),
    valueUsd: num(h.value),
  }))
}

export async function fetchTrades(mint: string): Promise<Trade[]> {
  const body = await getJson<{ trades: Trade[] }>(`/token/${mint}/trades`)
  return body.trades
}

export interface TrendingPool {
  name: string
  mint: string
  priceChange1h: number | null
  volume24hUsd: number
}

export async function fetchTrending(): Promise<TrendingPool[]> {
  const body = await getJson<{ data: RawPool[] }>('/trending')
  return body.data
    .map((p) => ({
      name: p.attributes.name,
      mint: (p.relationships?.base_token?.data?.id ?? '').replace(/^solana_/, ''),
      priceChange1h: null,
      volume24hUsd: num(p.attributes.volume_usd?.h24),
    }))
    .filter((p) => isMint(p.mint) && p.mint !== SOL_MINT)
}

export async function fetchPrices(mints: string[]): Promise<Record<string, number>> {
  if (mints.length === 0) return {}
  const body = await getJson<{ data: { attributes: { token_prices: Record<string, string> } } }>(
    `/prices/${mints.join(',')}`,
  )
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(body.data.attributes.token_prices ?? {})) {
    const n = num(v)
    if (Number.isFinite(n)) out[k] = n
  }
  return out
}

export async function fetchExitQuote(
  mint: string,
  decimals: number,
  priceUsd: number | null,
  sellUsd = 500,
): Promise<ExitQuote | null> {
  if (!priceUsd || !Number.isFinite(priceUsd) || priceUsd <= 0) return null
  const amount = BigInt(Math.max(1, Math.floor((sellUsd / priceUsd) * 10 ** decimals)))
  const url = `${JUPITER_URL}/quote?inputMint=${mint}&outputMint=${SOL_MINT}&amount=${amount}&slippageBps=300`
  const res = await fetch(url)
  if (res.status === 400 || res.status === 404) {
    const text = await res.text()
    if (/no route|could not find any route|TOKEN_NOT_TRADABLE/i.test(text))
      return { routeFound: false, priceImpactPct: null, sellUsd }
    return null
  }
  if (!res.ok) return null
  const q = (await res.json()) as { priceImpactPct?: string }
  const impact = Number(q.priceImpactPct)
  return { routeFound: true, priceImpactPct: Number.isFinite(impact) ? impact * 100 : null, sellUsd }
}
