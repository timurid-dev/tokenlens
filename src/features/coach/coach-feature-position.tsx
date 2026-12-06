import Ionicons from '@expo/vector-icons/Ionicons'
import * as Linking from 'expo-linking'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { TextArea } from 'heroui-native/text-area'
import { Text, View } from 'react-native'

import { setNote, TAGS, toggleTag, useCoachState, useJournalEntry } from '@/features/coach/data-access/journal'
import { useWalletReport } from '@/features/coach/data-access/use-wallet-report'
import { BAD, GOOD } from '@/features/coach/ui/coach-ui-insight'
import { duration, money, shortAddress, signedMoney, signedPct } from '@/features/coach/util/format'
import { breaksRule, ruleText } from '@/features/coach/util/rules'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { LOCALE } from '@/features/core/util/locale'

function Row({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View className="flex-row justify-between gap-3 py-1">
      <Text className="text-sm text-neutral-500 dark:text-neutral-400">{label}</Text>
      <Text
        className="flex-1 text-right text-sm text-neutral-900 dark:text-white"
        style={color ? { color } : undefined}
      >
        {value}
      </Text>
    </View>
  )
}

function when(t: number): string {
  return new Date(t * 1000).toLocaleString(LOCALE, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function CoachFeaturePosition({ wallet, id }: { wallet: string; id: string }) {
  const router = useRouter()
  const { tintColor } = useTheme()
  const { analysis, symbols } = useWalletReport(wallet)
  const entry = useJournalEntry(wallet, id)
  const { signed } = useCoachState()

  const p = analysis?.positions.find((x) => x.id === id)
  if (!analysis || !p) {
    return (
      <ShellUiPage>
        <Text className="text-neutral-500">Loading trade...</Text>
      </ShellUiPage>
    )
  }
  const c = analysis.ctx[p.id]
  const o = analysis.outcomes[p.id]
  const symbol = symbols[p.mint] ?? shortAddress(p.mint)
  const color = o.pnlUsd === null ? undefined : o.pnlUsd >= 0 ? GOOD : BAD
  const myRules = signed[wallet]
  const broken =
    myRules && p.openT >= Math.floor(myRules.signedAt / 1000)
      ? myRules.rules.filter((r) => breaksRule(r, p, c, o) === true)
      : []
  const note = entry?.note ?? ''

  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-2xl font-bold text-neutral-900 dark:text-white">{symbol}</Text>
        <Text className="text-sm text-neutral-500">{p.status === 'open' ? 'Still holding' : 'Closed'}</Text>
      </View>

      <Card className="p-4">
        <Card.Body>
          <Row label="Result" value={o.pnlUsd === null ? 'No current price' : signedMoney(o.pnlUsd)} color={color} />
          {o.returnPct !== null ? <Row label="Return" value={signedPct(o.returnPct)} color={color} /> : null}
          <Row label="Put in" value={money(p.buyUsd)} />
          <Row label="Taken out" value={money(p.sellUsd)} />
          {p.status === 'open' && o.valueUsd !== null ? <Row label="Value now" value={money(o.valueUsd)} /> : null}
          <Row label={p.status === 'open' ? 'Holding for' : 'Held for'} value={duration(o.holdSec)} />
          <Row label="Buys / sells" value={`${p.buys} / ${p.sells}`} />
        </Card.Body>
      </Card>

      <Card className="p-4">
        <Card.Body>
          <Card.Title>When you bought</Card.Title>
          <Row label="Time" value={when(p.openT)} />
          <Row
            label="Change before buy"
            value={
              c.runUpPct === null ? 'No data' : `${signedPct(c.runUpPct)}${c.runUpSinceLaunch ? ' since launch' : ''}`
            }
            color={c.runUpPct !== null && c.runUpPct >= 100 ? BAD : undefined}
          />
          <Row
            label="Pool age"
            value={c.poolAgeH === null ? 'No data' : duration(c.poolAgeH * 3600)}
            color={c.poolAgeH !== null && c.poolAgeH < 24 ? BAD : undefined}
          />
          <Row
            label="Right after a loss"
            value={c.afterLoss ? 'Yes, within 30 min' : 'No'}
            color={c.afterLoss ? BAD : undefined}
          />
        </Card.Body>
      </Card>

      {broken.length > 0 ? (
        <Card className="p-4" style={{ borderColor: BAD, borderWidth: 1 }}>
          <Card.Body className="gap-1">
            <Card.Title>Broke your signed rules</Card.Title>
            {broken.map((r) => (
              <Text key={r.kind} className="text-sm text-neutral-700 dark:text-neutral-300">
                • {ruleText(r)}
              </Text>
            ))}
          </Card.Body>
        </Card>
      ) : null}

      <Card className="p-4">
        <Card.Body className="gap-3">
          <Card.Title>Why did you take this trade?</Card.Title>
          <View className="flex-row flex-wrap gap-2">
            {TAGS.map((t) => {
              const on = entry?.tags.includes(t) ?? false
              return (
                <Chip
                  key={t}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  color={on ? 'accent' : 'default'}
                  hitSlop={6}
                  onPress={() => toggleTag(wallet, id, t)}
                  size="lg"
                  variant={on ? 'primary' : 'secondary'}
                >
                  {t}
                </Chip>
              )
            })}
          </View>
          <TextArea
            numberOfLines={3}
            onChangeText={(text) => setNote(wallet, id, text)}
            placeholder="Add a note"
            value={note}
          />
          <Text className="text-xs text-neutral-500">Notes and tags stay on this phone.</Text>
        </Card.Body>
      </Card>

      <View className="gap-2">
        <Button variant="outline" onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: p.mint } })}>
          Check this token now
        </Button>
        <Button variant="ghost" onPress={() => void Linking.openURL(`https://solscan.io/tx/${p.openTx}`)}>
          <View className="flex-row items-center gap-2">
            <Button.Label>View the first buy on Solscan</Button.Label>
            <Ionicons color={tintColor} name="open-outline" size={16} />
          </View>
        </Button>
      </View>
      <ScanUiAttribution label="Trades, prices and pool data powered by CoinGecko API" />
    </ShellUiPage>
  )
}
