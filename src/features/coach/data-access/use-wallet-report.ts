import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { fetchWalletPnl } from '@/features/coach/data-access/coach-api'
import { useJournal } from '@/features/coach/data-access/journal'
import {
  analyzeWallet,
  type LoadProgress,
  loadWalletData,
  readCachedData,
  writeCachedData,
} from '@/features/coach/data-access/wallet-data'
import { summarizePnl, symbolMap } from '@/features/coach/util/summary'

const FRESH_MS = 10 * 60 * 1000

export function useWalletReport(wallet: string) {
  const { tags, notes } = useJournal(wallet)
  const [progress, setProgress] = useState<LoadProgress | null>(null)

  const pnl = useQuery({
    queryKey: ['wallet-pnl', wallet],
    queryFn: ({ signal }) => fetchWalletPnl(wallet, signal),
    staleTime: FRESH_MS,
  })

  const data = useQuery({
    queryKey: ['wallet-data', wallet],
    queryFn: async ({ signal }) => {
      const d = await loadWalletData(wallet, setProgress, signal)
      writeCachedData(d)
      setProgress(null)
      return d
    },
    initialData: () => readCachedData(wallet),
    initialDataUpdatedAt: () => readCachedData(wallet)?.fetchedAt,
    staleTime: FRESH_MS,
    retry: 1,
  })

  const analysis = useMemo(() => (data.data ? analyzeWallet(data.data, tags) : null), [data.data, tags])

  const summary = useMemo(() => (pnl.data ? summarizePnl(pnl.data) : null), [pnl.data])

  const symbols = useMemo(() => {
    const out: Record<string, string> = {}
    for (const p of Object.values(data.data?.pools ?? {})) {
      const [a, b] = p.name.split(' / ')
      if (p.base && a) out[p.base] = a.trim()
      if (p.quote && b) out[p.quote] = b.trim()
    }
    return { ...out, ...symbolMap(pnl.data) }
  }, [data.data, pnl.data])

  return { pnl, data, progress, analysis, summary, symbols, notes, tags }
}
