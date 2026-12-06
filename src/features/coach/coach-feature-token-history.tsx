import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useMemo } from 'react'
import { Text } from 'react-native'

import { useJournal } from '@/features/coach/data-access/journal'
import { analyzeWallet, readCachedData } from '@/features/coach/data-access/wallet-data'
import { BAD } from '@/features/coach/ui/coach-ui-insight'
import { pct } from '@/features/coach/util/format'
import { compareBy, scored } from '@/features/coach/util/insights'

const MIN_SEEN = 3

export function CoachFeatureTokenHistory({
  poolAgeH,
  change24h,
}: {
  poolAgeH: number | null
  change24h: number | null
}) {
  const router = useRouter()
  const { account } = useMobileWallet()
  const address = account ? String(account.address) : null
  const { tags } = useJournal(address ?? '')

  const lines = useMemo(() => {
    if (!address) return null
    const data = readCachedData(address)
    if (!data) return null
    const a = analyzeWallet(data, tags)
    const items = scored(a.positions, a.ctx, a.outcomes)
    const out: string[] = []
    const add = (cond: boolean, id: string, what: string) => {
      if (!cond) return
      const g = compareBy(items, id)
      if (!g || g.inside.n < MIN_SEEN) return
      out.push(
        `${what} You bought ${g.inside.n} like this in the last 90 days: ${g.inside.wins} made money (${pct(g.inside.winRate * 100)})` +
          (g.rest.n ? ` vs ${pct(g.rest.winRate * 100)} of your other trades.` : '.'),
      )
    }
    add(poolAgeH !== null && poolAgeH < 24, 'new-pool', 'This pool is less than a day old.')
    add(change24h !== null && change24h >= 100, 'run-up', 'The price already more than doubled in 24 hours.')
    return out
  }, [address, tags, poolAgeH, change24h])

  if (!address) return null
  if (lines === null) {
    return (
      <Card className="p-4">
        <Card.Body className="gap-2">
          <Card.Title>Your history with trades like this</Card.Title>
          <Text className="text-sm text-neutral-600 dark:text-neutral-400">
            Analyze your wallet once and Tokenlens will compare this token with how your own similar trades went.
          </Text>
          <Button
            variant="outline"
            onPress={() => router.push({ pathname: '/report/[wallet]', params: { wallet: address } })}
          >
            Analyze my trades
          </Button>
        </Card.Body>
      </Card>
    )
  }
  if (lines.length === 0) return null
  return (
    <Card className="p-4" style={{ borderColor: BAD, borderWidth: 1 }}>
      <Card.Body className="gap-2">
        <Card.Title>Your history with trades like this</Card.Title>
        {lines.map((l) => (
          <Text key={l} className="text-sm text-neutral-700 dark:text-neutral-300">
            {l}
          </Text>
        ))}
      </Card.Body>
    </Card>
  )
}
