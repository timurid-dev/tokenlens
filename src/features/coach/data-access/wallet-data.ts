import { createMMKV } from 'react-native-mmkv'

import { type Analysis, analyze, MAX_TRADES, openMints, positionsToEnrich } from '@/features/coach/util/analyze'
import type { Candle, PoolMeta } from '@/features/coach/util/entry'
import type { Trade } from '@/features/coach/util/trades'
import {
  fetchCandlesBefore,
  fetchPoolMetas,
  fetchPricesBatched,
  fetchTradesPage,
} from '@/features/coach/data-access/coach-api'

export const WINDOW_DAYS = 30
export const WINDOWS = 3
const DAY = 86400
const CANDLE_WORKERS = 4
const WINDOW_STEP = 600

export interface WalletData {
  wallet: string
  fetchedAt: number
  from: number
  to: number
  truncated: boolean
  trades: Trade[]
  pools: Record<string, PoolMeta>
  candles: Record<string, Candle[]>
  prices: Record<string, number>
}

export interface LoadProgress {
  step: 'trades' | 'pools' | 'context' | 'prices'
  done: number
  total: number
}

const storage = createMMKV({ id: 'tokenlens-coach' })
const dataKey = (wallet: string) => `data:${wallet}`
const INDEX_KEY = 'data-index'
const MAX_CACHED = 12
const parsed = new Map<string, WalletData>()

function readIndex(): string[] {
  try {
    const raw = storage.getString(INDEX_KEY)
    const list: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list.filter((w): w is string => typeof w === 'string') : []
  } catch {
    return []
  }
}

export function readCachedData(wallet: string): WalletData | undefined {
  const hit = parsed.get(wallet)
  if (hit) return hit
  try {
    const raw = storage.getString(dataKey(wallet))
    if (!raw) return undefined
    const data = JSON.parse(raw) as WalletData
    parsed.set(wallet, data)
    return data
  } catch {
    return undefined
  }
}

export function writeCachedData(data: WalletData) {
  storage.set(dataKey(data.wallet), JSON.stringify(data))
  parsed.set(data.wallet, data)
  const index = [data.wallet, ...readIndex().filter((w) => w !== data.wallet)]
  for (const w of index.slice(MAX_CACHED)) {
    storage.remove(dataKey(w))
    parsed.delete(w)
  }
  storage.set(INDEX_KEY, JSON.stringify(index.slice(0, MAX_CACHED)))
}

const analyses = new WeakMap<WalletData, { key: string; result: Analysis }>()

export function analyzeWallet(data: WalletData, tags: Record<string, string[]>): Analysis {
  const tzOffsetMin = -new Date().getTimezoneOffset()
  const key = `${tzOffsetMin}|${JSON.stringify(tags)}`
  const hit = analyses.get(data)
  if (hit && hit.key === key) return hit.result
  const result = analyze({
    trades: data.trades,
    pools: data.pools,
    candles: data.candles,
    prices: data.prices,
    tags,
    tzOffsetMin,
    now: Math.floor(data.fetchedAt / 1000),
  })
  analyses.set(data, { key, result })
  return result
}

export async function loadWalletData(
  wallet: string,
  onProgress: (p: LoadProgress) => void,
  signal?: AbortSignal,
): Promise<WalletData> {
  const to = Math.floor(Date.now() / 1000 / WINDOW_STEP) * WINDOW_STEP
  const from = to - WINDOWS * WINDOW_DAYS * DAY
  const trades: Trade[] = []
  let truncated = false
  for (let w = 0; w < WINDOWS; w++) {
    onProgress({ step: 'trades', done: w, total: WINDOWS })
    if (trades.length >= MAX_TRADES) {
      truncated = true
      break
    }
    const end = to - w * WINDOW_DAYS * DAY
    let cursor: string | null = null
    do {
      const page = await fetchTradesPage(wallet, end - WINDOW_DAYS * DAY, end, cursor, signal)
      trades.push(...page.trades)
      cursor = page.next
    } while (cursor && trades.length < MAX_TRADES)
    if (cursor) truncated = true
  }
  const unique = new Map<string, Trade>()
  for (const t of trades) unique.set(`${t.tx}:${t.pool}:${t.inMint}:${t.outMint}:${t.inAmount}`, t)
  const kept = [...unique.values()].sort((a, b) => b.t - a.t).slice(0, MAX_TRADES)

  const targets = positionsToEnrich(kept)
  onProgress({ step: 'pools', done: 0, total: 1 })
  const pools: Record<string, PoolMeta> = {}
  for (const p of await fetchPoolMetas([...new Set(targets.map((t) => t.pool))], signal).catch(() => []))
    pools[p.address] = p

  const candles: Record<string, Candle[]> = {}
  const queue = [...targets]
  let done = 0
  onProgress({ step: 'context', done, total: targets.length })
  await Promise.all(
    Array.from({ length: CANDLE_WORKERS }, async () => {
      while (queue.length) {
        const p = queue.shift()
        if (!p) break
        try {
          candles[p.id] = await fetchCandlesBefore(p.pool, p.mint, p.openT, signal)
        } catch (e) {
          if (signal?.aborted) throw e
        }
        done += 1
        onProgress({ step: 'context', done, total: targets.length })
      }
    }),
  )

  onProgress({ step: 'prices', done: 0, total: 1 })
  const prices = await fetchPricesBatched(openMints(kept), signal).catch(() => ({}) as Record<string, number>)

  return { wallet, fetchedAt: Date.now(), from, to, truncated, trades: kept, pools, candles, prices }
}
