import Ionicons from '@expo/vector-icons/Ionicons'
import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useEffect, useMemo } from 'react'
import { Image, Share, Text, View } from 'react-native'

import {
  ApiError,
  fetchExitQuote,
  fetchHolders,
  fetchPools,
  fetchTokenInfo,
  fetchTrades,
  type PoolView,
} from '@/features/scan/data-access/scan-api'
import { removeWatch, updateWatchIfPresent, upsertWatch, useWatchlist } from '@/features/scan/data-access/watchlist'
import { CoachFeatureTokenHistory } from '@/features/coach/coach-feature-token-history'
import { ScanFeatureSignReport } from '@/features/scan/scan-feature-sign-report'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { ScanUiCheck, levelColor } from '@/features/scan/ui/scan-ui-check'
import { assess, usd, type Verdict } from '@/features/scan/util/assess'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { ellipsify } from '@/features/wallet/util/ellipsify'

function price(p: number | null | undefined): string {
  if (p == null || !Number.isFinite(p)) return '?'
  if (p >= 1) return `$${p.toLocaleString('en-US', { maximumFractionDigits: 4 })}`
  return `$${p.toPrecision(4)}`
}

export function reportText(symbol: string, mint: string, verdict: Verdict, at: Date): string {
  const lines = verdict.checks.filter((c) => c.level !== 'ok').map((c) => `- ${c.title}: ${c.detail}`)
  return [
    `Tokenlens check for ${symbol} (${mint})`,
    `${verdict.label} at ${at.toISOString()}`,
    ...(lines.length ? lines : ['- No red flags found']),
    'On-chain data powered by Coingecko API',
  ].join('\n')
}

export function ScanFeatureReport({ mint }: { mint: string }) {
  const { isWatching } = useWatchlist()
  const info = useQuery({ queryKey: ['info', mint], queryFn: () => fetchTokenInfo(mint), retry: 1 })
  const pools = useQuery({ queryKey: ['pools', mint], queryFn: () => fetchPools(mint), retry: 1 })
  const top: PoolView | undefined = pools.data?.find((p) => p.priceUsd !== null)
  const priceUsd = top?.priceUsd ?? null
  const decimals = info.data?.decimals ?? null
  const exit = useQuery({
    enabled: decimals !== null && priceUsd !== null,
    queryKey: ['exit', mint, priceUsd !== null],
    queryFn: () => fetchExitQuote(mint, decimals ?? 0, priceUsd),
    retry: 0,
  })
  const holders = useQuery({ queryKey: ['holders', mint], queryFn: () => fetchHolders(mint), retry: 0 })
  const trades = useQuery({ queryKey: ['trades', mint], queryFn: () => fetchTrades(mint), retry: 0 })

  const ready = info.isSuccess && pools.isSuccess && !exit.isLoading
  const verdict = useMemo(
    () =>
      ready
        ? assess({ info: info.data ?? null, pools: pools.data ?? [], exit: exit.data ?? null, now: new Date() })
        : null,
    [ready, info.data, pools.data, exit.data],
  )
  const symbol = info.data?.symbol ?? ellipsify(mint)
  const poolAgeH = useMemo(() => {
    const times = (pools.data ?? [])
      .map((p) => (p.createdAt ? Date.parse(p.createdAt) : NaN))
      .filter((t) => Number.isFinite(t))
    return times.length ? (pools.dataUpdatedAt - Math.min(...times)) / 3_600_000 : null
  }, [pools.data, pools.dataUpdatedAt])

  useEffect(() => {
    if (!verdict) return
    void Haptics.notificationAsync(
      verdict.level === 'risk'
        ? Haptics.NotificationFeedbackType.Error
        : verdict.level === 'warn'
          ? Haptics.NotificationFeedbackType.Warning
          : Haptics.NotificationFeedbackType.Success,
    )
    updateWatchIfPresent({
      mint,
      symbol,
      level: verdict.level,
      label: verdict.label,
      priceUsd,
      checkedAt: new Date().toISOString(),
    })
  }, [verdict, mint, symbol, priceUsd])

  const flow = useMemo(() => {
    const list = trades.data ?? []
    if (list.length === 0) return null
    const sells = list.filter((t) => t.kind === 'sell')
    const buys = list.filter((t) => t.kind === 'buy')
    const sellUsd = sells.reduce((s, t) => s + t.usd, 0)
    const buyUsd = buys.reduce((s, t) => s + t.usd, 0)
    const biggest = [...sells].sort((a, b) => b.usd - a.usd)[0]
    const from = list[list.length - 1]?.t
    return { count: list.length, sells: sells.length, buys: buys.length, sellUsd, buyUsd, biggest, from }
  }, [trades.data])

  if (info.isError || pools.isError) {
    const err = (info.error ?? pools.error) as Error
    const notFound = err instanceof ApiError && err.status === 404
    return (
      <ShellUiPage centered>
        <Text className="text-center text-lg text-neutral-900 dark:text-white">
          {notFound
            ? 'Coingecko has no data for this token yet.'
            : 'Could not load token data. Check your connection and try again.'}
        </Text>
        <Button variant="outline" onPress={() => void Promise.all([info.refetch(), pools.refetch()])}>
          Try again
        </Button>
      </ShellUiPage>
    )
  }

  return (
    <ShellUiPage>
      <View className="flex-row items-center gap-3">
        {info.data?.image_url ? (
          <Image className="h-12 w-12 rounded-full" source={{ uri: info.data.image_url }} />
        ) : null}
        <View className="flex-1">
          <Text className="text-2xl font-bold text-neutral-900 dark:text-white" numberOfLines={1}>
            {info.data ? `${info.data.name} (${info.data.symbol})` : 'Loading...'}
          </Text>
          <Text className="text-sm text-neutral-500 dark:text-neutral-400">
            {price(priceUsd)}
            {top?.priceChange24h != null
              ? `  ${top.priceChange24h >= 0 ? '+' : ''}${top.priceChange24h.toFixed(1)}% 24h`
              : ''}
            {top?.marketCapUsd ? `  MC ${usd(top.marketCapUsd)}` : top?.fdvUsd ? `  FDV ${usd(top.fdvUsd)}` : ''}
          </Text>
          <Text className="text-xs text-neutral-500 dark:text-neutral-400">{mint}</Text>
        </View>
      </View>

      <Card
        className="p-4"
        style={{ borderColor: verdict ? levelColor(verdict.level) : undefined, borderWidth: verdict ? 2 : 0 }}
      >
        <Card.Body className="gap-1">
          <Text className="text-xl font-bold" style={{ color: verdict ? levelColor(verdict.level) : undefined }}>
            {verdict ? verdict.label : 'Checking...'}
          </Text>
          <Text className="text-sm text-neutral-500 dark:text-neutral-400">
            Checks are signals, not guarantees. Always size your trade to what you can lose.
          </Text>
        </Card.Body>
      </Card>

      {verdict ? (
        <View className="gap-2">
          {verdict.checks.map((c) => (
            <ScanUiCheck key={c.id} check={c} />
          ))}
        </View>
      ) : null}

      {verdict ? <CoachFeatureTokenHistory change24h={top?.priceChange24h ?? null} poolAgeH={poolAgeH} /> : null}

      <Card className="p-4">
        <Card.Body className="gap-2">
          <Card.Title>Top holders</Card.Title>
          {holders.isLoading ? <Text className="text-neutral-500">Loading...</Text> : null}
          {holders.isError ? (
            <Text className="text-neutral-500">Top holders are not available for this token.</Text>
          ) : null}
          {(holders.data ?? []).slice(0, 10).map((h) => (
            <View key={h.address} className="flex-row justify-between">
              <Text className="text-sm text-neutral-900 dark:text-white">
                #{h.rank} {h.label ?? ellipsify(h.address)}
              </Text>
              <Text className="text-sm text-neutral-500 dark:text-neutral-400">
                {h.percentage.toFixed(2)}% · {usd(h.valueUsd)}
              </Text>
            </View>
          ))}
        </Card.Body>
      </Card>

      <Card className="p-4">
        <Card.Body className="gap-2">
          <Card.Title>Recent trades</Card.Title>
          {trades.isLoading ? <Text className="text-neutral-500">Loading...</Text> : null}
          {trades.isError ? <Text className="text-neutral-500">Trades are not available for this token.</Text> : null}
          {flow ? (
            <View className="gap-1">
              <Text className="text-sm text-neutral-900 dark:text-white">
                Last {flow.count} trades: {flow.buys} buys ({usd(flow.buyUsd)}) and {flow.sells} sells (
                {usd(flow.sellUsd)}).
              </Text>
              {flow.biggest ? (
                <Text className="text-sm text-neutral-500 dark:text-neutral-400">
                  Biggest sell: {usd(flow.biggest.usd)} by {ellipsify(flow.biggest.wallet)}.
                </Text>
              ) : null}
            </View>
          ) : null}
        </Card.Body>
      </Card>

      <ScanUiAttribution />

      {verdict ? (
        <View className="gap-3">
          <Button
            variant="outline"
            onPress={() => {
              if (isWatching(mint)) {
                removeWatch(mint)
                return
              }
              upsertWatch({
                mint,
                symbol,
                level: verdict.level,
                label: verdict.label,
                priceUsd,
                checkedAt: new Date().toISOString(),
              })
            }}
          >
            <View className="flex-row items-center gap-2">
              <Ionicons name={isWatching(mint) ? 'eye-off-outline' : 'eye-outline'} size={18} color="#208AEF" />
              <Button.Label>{isWatching(mint) ? 'Stop watching' : 'Watch this token'}</Button.Label>
            </View>
          </Button>
          <Button
            variant="outline"
            onPress={() => void Share.share({ message: reportText(symbol, mint, verdict, new Date()) })}
          >
            Share report
          </Button>
          <ScanFeatureSignReport mint={mint} symbol={symbol} verdict={verdict} />
        </View>
      ) : null}
    </ShellUiPage>
  )
}
