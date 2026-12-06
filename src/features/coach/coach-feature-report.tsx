import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'

import { DEMO_WALLETS } from '@/features/coach/data-access/demo-wallets'
import { addDraftRule, markSeen, rememberWallet, useCoachState } from '@/features/coach/data-access/journal'
import { useWalletReport } from '@/features/coach/data-access/use-wallet-report'
import type { LoadProgress } from '@/features/coach/data-access/wallet-data'
import { BAD, CoachUiInsight, CoachUiStat, GOOD, toneColor } from '@/features/coach/ui/coach-ui-insight'
import type { Analysis } from '@/features/coach/util/analyze'
import { duration, money, pct, shortAddress, signedMoney } from '@/features/coach/util/format'
import type { Rule } from '@/features/coach/util/rules'
import type { PnlSummary } from '@/features/coach/util/summary'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { formatError } from '@/features/wallet/util/format-error'
import { LOCALE } from '@/features/core/util/locale'

const MIN_SETTLED = 10

function progressText(p: LoadProgress | null): string {
  if (!p) return 'Starting...'
  if (p.step === 'trades') return `Reading swaps: month ${p.done + 1} of ${p.total}`
  if (p.step === 'pools') return 'Looking up pool ages'
  if (p.step === 'context') return `Checking prices before each buy: ${p.done} of ${p.total}`
  return 'Getting current prices'
}

function day(t: number): string {
  return new Date(t * 1000).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' })
}

function AllTime({ summary }: { summary: PnlSummary }) {
  return (
    <Card className="p-4">
      <Card.Body className="gap-2">
        <Card.Title>All time on Solana</Card.Title>
        <Text className="text-sm text-neutral-600 dark:text-neutral-400">
          {summary.tokens} tokens traded.{' '}
          {summary.winRate !== null
            ? `${summary.winners} of ${summary.sold} sold tokens made a profit (${pct(summary.winRate * 100)}).`
            : 'No sold tokens yet.'}
        </Text>
        <View className="flex-row gap-2">
          <CoachUiStat label="Realized" value={signedMoney(summary.realized)} color={toneColor(summary.realized)} />
          <CoachUiStat
            label="Unrealized"
            value={signedMoney(summary.unrealized)}
            color={toneColor(summary.unrealized)}
          />
        </View>
        {summary.best ? (
          <Text className="text-sm text-neutral-700 dark:text-neutral-300">
            Best: {summary.best.symbol} {signedMoney(summary.best.realized ?? 0)}
            {summary.worst ? `  ·  Worst: ${summary.worst.symbol} ${signedMoney(summary.worst.realized ?? 0)}` : ''}
          </Text>
        ) : null}
        {summary.tokens > summary.listed + 5 ? (
          <Text className="text-xs text-neutral-500">Best and worst are among the 300 most-bought tokens.</Text>
        ) : null}
      </Card.Body>
    </Card>
  )
}

function Patterns({ analysis, drafts, onRule }: { analysis: Analysis; drafts: Rule[]; onRule: (r: Rule) => void }) {
  const added = (r: Rule | null) => !!r && drafts.some((d) => d.kind === r.kind)
  const others = analysis.insights.filter((i) => i !== analysis.habit)
  return (
    <View className="gap-3">
      {analysis.habit ? (
        <CoachUiInsight
          headline
          insight={analysis.habit}
          onMakeRule={() => analysis.habit?.rule && onRule(analysis.habit.rule)}
          ruleAdded={added(analysis.habit.rule)}
        />
      ) : (
        <Card className="p-4">
          <Card.Body className="gap-1">
            <Card.Title>No costly habit stands out</Card.Title>
            <Text className="text-sm text-neutral-600 dark:text-neutral-400">
              None of the patterns Tokenlens checks did clearly worse than the rest of these trades.
            </Text>
          </Card.Body>
        </Card>
      )}
      {others.map((i) => (
        <CoachUiInsight key={i.id} insight={i} onMakeRule={() => i.rule && onRule(i.rule)} ruleAdded={added(i.rule)} />
      ))}
    </View>
  )
}

export function CoachFeatureReport({ wallet }: { wallet: string }) {
  const router = useRouter()
  const { tintColor } = useTheme()
  const { account } = useMobileWallet()
  const { drafts, seen } = useCoachState()
  const report = useWalletReport(wallet)
  const { analysis, data, pnl, progress, summary, symbols, tags } = report
  const [seenAtOpen] = useState(() => seen[wallet] ?? 0)
  const buzzed = useRef(false)
  const isMine = account ? String(account.address) === wallet : false
  const demo = DEMO_WALLETS.find((d) => d.address === wallet)

  useEffect(() => {
    rememberWallet(wallet, isMine ? 'My wallet' : (demo?.label ?? null))
  }, [wallet, isMine, demo?.label])

  useEffect(() => {
    if (analysis?.lastT) markSeen(wallet, analysis.lastT)
    if (analysis?.habit && !buzzed.current) {
      buzzed.current = true
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    }
  }, [analysis, wallet])

  const fresh = useMemo(
    () => (analysis && seenAtOpen > 0 ? analysis.positions.filter((p) => p.openT > seenAtOpen) : []),
    [analysis, seenAtOpen],
  )

  const loading = data.isFetching && !data.data
  const enough = analysis ? analysis.settled >= MIN_SETTLED : false

  function onRule(r: Rule) {
    addDraftRule(r)
    void Haptics.selectionAsync()
  }

  return (
    <ShellUiPage>
      <View className="gap-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-2xl font-bold text-neutral-900 dark:text-white">{shortAddress(wallet)}</Text>
          {isMine ? (
            <Chip size="sm" variant="soft" color="accent">
              My wallet
            </Chip>
          ) : null}
        </View>
        {demo ? <Text className="text-sm text-neutral-500">Public wallet: {demo.label}</Text> : null}
      </View>

      {summary ? <AllTime summary={summary} /> : null}
      {pnl.isLoading ? <Text className="text-neutral-500">Loading all-time results...</Text> : null}

      {loading ? (
        <Card className="p-4">
          <Card.Body className="flex-row items-center gap-3">
            <ActivityIndicator color={tintColor} />
            <Text className="flex-1 text-sm text-neutral-700 dark:text-neutral-300">{progressText(progress)}</Text>
          </Card.Body>
        </Card>
      ) : null}
      {data.isFetching && data.data ? <Text className="text-xs text-neutral-500">Refreshing...</Text> : null}

      {data.isError && !data.data ? (
        <Card className="p-4">
          <Card.Body className="gap-2">
            <Text className="text-sm text-red-600">Could not load trades: {formatError(data.error)}</Text>
            <Button variant="outline" onPress={() => void data.refetch()}>
              Try again
            </Button>
          </Card.Body>
        </Card>
      ) : null}

      {analysis ? (
        <>
          {analysis.trades === 0 ? (
            <Card className="p-4">
              <Card.Body className="gap-2">
                <Card.Title>No swaps in the last 90 days</Card.Title>
                <Text className="text-sm text-neutral-600 dark:text-neutral-400">
                  {isMine
                    ? 'Once you trade, come back and Tokenlens will find your patterns. You can still set and sign your rules now.'
                    : 'This wallet has no token swaps on Solana in this period.'}
                </Text>
                {DEMO_WALLETS[0] && DEMO_WALLETS[0].address !== wallet ? (
                  <Button
                    onPress={() =>
                      router.push({ pathname: '/report/[wallet]', params: { wallet: DEMO_WALLETS[0].address } })
                    }
                  >
                    See a sample report
                  </Button>
                ) : null}
                {isMine ? (
                  <Button variant="outline" onPress={() => router.push('/rules')}>
                    Set my trading rules
                  </Button>
                ) : null}
              </Card.Body>
            </Card>
          ) : null}

          {analysis.botLike ? (
            <Card className="p-4" style={{ borderColor: '#D97706', borderWidth: 1 }}>
              <Card.Body>
                <Text className="text-sm text-neutral-700 dark:text-neutral-300">
                  {Math.round(analysis.tradesPerDay)} swaps per active day. This looks like a trading bot, so the
                  patterns below may not describe human decisions.
                </Text>
              </Card.Body>
            </Card>
          ) : null}

          {fresh.length > 0 ? (
            <Card className="p-4" style={{ borderColor: '#208AEF', borderWidth: 1 }}>
              <Card.Body className="gap-1">
                <Card.Title>
                  {fresh.length} new {fresh.length === 1 ? 'trade' : 'trades'} since you last looked
                </Card.Title>
                <Text className="text-sm text-neutral-600 dark:text-neutral-400">
                  Tag why you took them while you still remember. Tagged trades get their own comparison in this report.
                </Text>
              </Card.Body>
            </Card>
          ) : null}

          {analysis.trades > 0 && enough ? <Patterns analysis={analysis} drafts={drafts} onRule={onRule} /> : null}
          {analysis.trades > 0 && !enough ? (
            <Card className="p-4">
              <Card.Body className="gap-1">
                <Card.Title>Not enough finished trades yet</Card.Title>
                <Text className="text-sm text-neutral-600 dark:text-neutral-400">
                  Patterns need at least {MIN_SETTLED} trades that are closed or older than a day. This wallet has{' '}
                  {analysis.settled} in the last 90 days.
                </Text>
              </Card.Body>
            </Card>
          ) : null}

          {analysis.settled > 0 ? (
            <View className="flex-row gap-2">
              <CoachUiStat label="Trades counted" value={String(analysis.settled)} />
              <CoachUiStat label="Made money" value={analysis.winRate !== null ? pct(analysis.winRate * 100) : '-'} />
              <CoachUiStat label="Net" value={signedMoney(analysis.pnl)} color={toneColor(analysis.pnl)} />
            </View>
          ) : null}

          {analysis.positions.length > 0 ? (
            <View className="gap-2">
              <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Trades</Text>
              {analysis.positions.slice(0, 40).map((p) => {
                const o = analysis.outcomes[p.id]
                const t = tags[p.id] ?? []
                return (
                  <Pressable
                    key={p.id}
                    className="flex-row items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
                    onPress={() => router.push({ pathname: '/position/[wallet]/[id]', params: { wallet, id: p.id } })}
                  >
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row items-center gap-2">
                        <Text className="text-base font-medium text-neutral-900 dark:text-white">
                          {symbols[p.mint] ?? shortAddress(p.mint)}
                        </Text>
                        {p.openT > seenAtOpen && seenAtOpen > 0 ? (
                          <Text className="text-xs font-semibold" style={{ color: '#208AEF' }}>
                            NEW
                          </Text>
                        ) : null}
                      </View>
                      <Text className="text-xs text-neutral-500">
                        {day(p.openT)} · in {money(p.buyUsd)} ·{' '}
                        {p.status === 'open' ? 'still holding' : `held ${duration(o.holdSec)}`}
                        {t.length ? ` · ${t.join(', ')}` : ''}
                      </Text>
                    </View>
                    <Text
                      className="text-sm font-semibold"
                      style={{ color: o.pnlUsd === null ? undefined : o.pnlUsd >= 0 ? GOOD : BAD }}
                    >
                      {o.pnlUsd === null ? 'no price' : signedMoney(o.pnlUsd)}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          ) : null}

          {analysis.trades > 0 ? (
            <Text className="text-xs text-neutral-500">
              Based on {analysis.trades} swaps
              {analysis.firstT && analysis.lastT ? ` from ${day(analysis.firstT)} to ${day(analysis.lastT)}` : ''}
              {data.data?.truncated ? ' (most recent 1,000 only)' : ''}. Open trades are valued at today’s price and
              counted once they are a day old.
              {analysis.unmatchedSells > 0
                ? ` ${analysis.unmatchedSells} sells had no buy in this period (bought earlier or received by transfer) and were left out.`
                : ''}
              {analysis.unpriced > 0
                ? ` ${analysis.unpriced} open trades have no current price and were left out.`
                : ''}
            </Text>
          ) : null}
        </>
      ) : null}

      <ScanUiAttribution label="Trades, prices and pool data powered by CoinGecko API" />
    </ShellUiPage>
  )
}
