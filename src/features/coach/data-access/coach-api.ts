import { ApiError, PROXY_URL } from '@/features/scan/data-access/scan-api'
import type { Candle, PoolMeta } from '@/features/coach/util/entry'
import type { WalletPnl } from '@/features/coach/util/summary'
import type { Trade } from '@/features/coach/util/trades'

const ATTEMPT_TIMEOUT_MS = 30_000
const BACKOFF_MS = [1500, 4000]

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(id)
      reject(new Error('Cancelled'))
    })
  })
}

async function proxyGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  let last: unknown = null
  for (let attempt = 0; attempt <= BACKOFF_MS.length; attempt++) {
    if (signal?.aborted) throw new Error('Cancelled')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS)
    const onAbort = () => controller.abort()
    signal?.addEventListener('abort', onAbort)
    try {
      const res = await fetch(`${PROXY_URL}${path}`, {
        headers: { accept: 'application/json' },
        signal: controller.signal,
      })
      if (res.ok) return (await res.json()) as T
      last = new ApiError(`Request failed (${res.status})`, res.status)
      if (res.status < 500 && res.status !== 429) throw last
    } catch (e) {
      if (e instanceof ApiError && e.status < 500 && e.status !== 429) throw e
      if (signal?.aborted) throw new Error('Cancelled')
      last = e
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }
    if (attempt < BACKOFF_MS.length) await sleep(BACKOFF_MS[attempt], signal)
  }
  throw last instanceof Error ? last : new Error('Request failed')
}

export function fetchWalletPnl(wallet: string, signal?: AbortSignal): Promise<WalletPnl> {
  return proxyGet<WalletPnl>(`/wallet/${wallet}/pnl`, signal)
}

export function fetchTradesPage(
  wallet: string,
  from: number,
  to: number,
  cursor: string | null,
  signal?: AbortSignal,
): Promise<{ next: string | null; trades: Trade[] }> {
  const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
  return proxyGet(`/wallet/${wallet}/trades/${from}/${to}${q}`, signal)
}

export async function fetchPoolMetas(addresses: string[], signal?: AbortSignal): Promise<PoolMeta[]> {
  const out: PoolMeta[] = []
  for (let i = 0; i < addresses.length; i += 30) {
    const body = await proxyGet<{ pools: PoolMeta[] }>(`/pools/${addresses.slice(i, i + 30).join(',')}`, signal)
    out.push(...body.pools)
  }
  return out
}

export async function fetchCandlesBefore(
  pool: string,
  mint: string,
  before: number,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const body = await proxyGet<{ candles: Candle[] }>(`/pool/${pool}/token/${mint}/before/${before}`, signal)
  return body.candles
}

export async function fetchPricesBatched(mints: string[], signal?: AbortSignal): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (let i = 0; i < mints.length; i += 30) {
    const body = await proxyGet<{ data: { attributes: { token_prices: Record<string, string | null> } } }>(
      `/prices/${mints.slice(i, i + 30).join(',')}`,
      signal,
    )
    for (const [k, v] of Object.entries(body.data?.attributes?.token_prices ?? {})) {
      const n = Number(v)
      if (v !== null && Number.isFinite(n)) out[k] = n
    }
  }
  return out
}
