import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'
import { createMMKV } from 'react-native-mmkv'

export interface WatchItem {
  mint: string
  symbol: string
  level: 'risk' | 'warn' | 'ok'
  label: string
  priceUsd: number | null
  checkedAt: string
}

const KEY = 'tokenlens:watchlist'
const storage = createMMKV({ id: 'tokenlens-watchlist' })

function load(): WatchItem[] {
  try {
    const raw = storage.getString(KEY)
    return raw ? (JSON.parse(raw) as WatchItem[]) : []
  } catch {
    return []
  }
}

export const $watchlist = atom<WatchItem[]>(load())

$watchlist.listen((items) => storage.set(KEY, JSON.stringify(items)))

export function upsertWatch(item: WatchItem) {
  const rest = $watchlist.get().filter((w) => w.mint !== item.mint)
  $watchlist.set([item, ...rest].slice(0, 50))
}

export function updateWatchIfPresent(item: WatchItem) {
  if ($watchlist.get().some((w) => w.mint === item.mint)) upsertWatch(item)
}

export function removeWatch(mint: string) {
  $watchlist.set($watchlist.get().filter((w) => w.mint !== mint))
}

export function useWatchlist() {
  const items = useStore($watchlist)
  return { items, isWatching: (mint: string) => items.some((w) => w.mint === mint) }
}
