import { address as toAddress } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import type { Account } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { fetchPools, fetchPrices, fetchTokenInfo } from '@/features/scan/data-access/scan-api'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { levelColor } from '@/features/scan/ui/scan-ui-check'
import { assess, usd, type Verdict } from '@/features/scan/util/assess'
import { mainnetRpc } from '@/features/wallet/data-access/mainnet-rpc'
import { ellipsify } from '@/features/wallet/util/ellipsify'

const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PEnBqCXEpPxuEb']

interface Holding {
  mint: string
  amount: number
  valueUsd: number | null
}

const PRICE_BATCH = 30
const MAX_PRICED = 150

async function loadHoldings(owner: string): Promise<Holding[]> {
  const results = await Promise.all(
    TOKEN_PROGRAMS.map((programId) =>
      mainnetRpc
        .getTokenAccountsByOwner(toAddress(owner), { programId: toAddress(programId) }, { encoding: 'jsonParsed' })
        .send(),
    ),
  )
  const byMint = new Map<string, number>()
  for (const r of results) {
    for (const acc of r.value) {
      const info = (
        acc.account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number | null } } } }
      ).parsed?.info
      const mint = info?.mint
      const amount = info?.tokenAmount?.uiAmount ?? 0
      if (mint && amount > 0) byMint.set(mint, (byMint.get(mint) ?? 0) + amount)
    }
  }
  const mints = [...byMint.keys()].slice(0, MAX_PRICED)
  const batches = await Promise.all(
    Array.from({ length: Math.ceil(mints.length / PRICE_BATCH) }, (_, i) =>
      fetchPrices(mints.slice(i * PRICE_BATCH, (i + 1) * PRICE_BATCH)).catch(() => ({}) as Record<string, number>),
    ),
  )
  const prices: Record<string, number> = Object.assign({}, ...batches)
  return mints
    .map((mint) => {
      const amount = byMint.get(mint) ?? 0
      const p = prices[mint]
      return { mint, amount, valueUsd: p ? p * amount : null }
    })
    .sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1))
}

interface Scored {
  symbol: string
  verdict: Verdict
}

async function scoreHolding(mint: string): Promise<Scored> {
  const [info, pools] = await Promise.all([fetchTokenInfo(mint), fetchPools(mint)])
  return { symbol: info.symbol, verdict: assess({ info, pools, exit: null, now: new Date() }) }
}

export function ScanFeatureHoldings({ account }: { account: Account }) {
  const router = useRouter()
  const owner = String(account.address)
  const holdings = useQuery({ queryKey: ['holdings', owner], queryFn: () => loadHoldings(owner) })
  const [scores, setScores] = useState<Record<string, Scored | 'error'>>({})
  const [scanning, setScanning] = useState(false)

  async function scanAll() {
    setScanning(true)
    for (const h of (holdings.data ?? []).slice(0, 10)) {
      try {
        const s = await scoreHolding(h.mint)
        setScores((prev) => ({ ...prev, [h.mint]: s }))
      } catch {
        setScores((prev) => ({ ...prev, [h.mint]: 'error' }))
      }
    }
    setScanning(false)
  }

  return (
    <Card className="p-4">
      <Card.Body className="gap-3">
        <Card.Title>Risk check my tokens</Card.Title>
        <Card.Description>Your mainnet token balances, valued and checked for red flags.</Card.Description>
        {holdings.isLoading ? <Text className="text-neutral-500">Loading balances...</Text> : null}
        {holdings.isError ? <Text className="text-sm text-red-600">Could not load token balances.</Text> : null}
        {holdings.data && holdings.data.length === 0 ? (
          <Text className="text-neutral-500">No tokens in this wallet on mainnet.</Text>
        ) : null}
        {(holdings.data ?? []).map((h) => {
          const s = scores[h.mint]
          return (
            <Pressable
              key={h.mint}
              className="flex-row items-center justify-between border-b border-neutral-100 py-2 dark:border-neutral-900"
              onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: h.mint } })}
            >
              <View className="flex-1">
                <Text className="text-base text-neutral-900 dark:text-white">
                  {s && s !== 'error' ? s.symbol : ellipsify(h.mint)}
                </Text>
                <Text className="text-xs text-neutral-500">
                  {h.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                  {h.valueUsd != null ? ` · ${usd(h.valueUsd)}` : ''}
                </Text>
              </View>
              {s === 'error' ? <Text className="text-xs text-neutral-500">no data</Text> : null}
              {s && s !== 'error' ? (
                <Text className="text-sm" style={{ color: levelColor(s.verdict.level) }}>
                  {s.verdict.label}
                </Text>
              ) : null}
            </Pressable>
          )
        })}
        {holdings.data && holdings.data.length > 0 ? (
          <Button isDisabled={scanning} onPress={() => void scanAll()}>
            {scanning ? 'Checking...' : 'Check my top 10 tokens'}
          </Button>
        ) : null}
        <ScanUiAttribution />
      </Card.Body>
    </Card>
  )
}
