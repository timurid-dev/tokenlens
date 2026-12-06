import Ionicons from '@expo/vector-icons/Ionicons'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Text, View } from 'react-native'

import type { Insight } from '@/features/coach/util/insights'

export const BAD = '#DC2626'
export const GOOD = '#16A34A'

export function toneColor(n: number | null): string | undefined {
  if (n === null || n === 0) return undefined
  return n > 0 ? GOOD : BAD
}

export function CoachUiInsight({
  insight,
  headline,
  onMakeRule,
  ruleAdded,
}: {
  insight: Insight
  headline?: boolean
  onMakeRule?: () => void
  ruleAdded?: boolean
}) {
  const color = insight.tone === 'bad' ? BAD : GOOD
  return (
    <Card className="p-4" style={{ borderColor: color, borderWidth: headline ? 2 : 1 }}>
      <Card.Body className="gap-2">
        {headline ? (
          <Text className="text-xs font-semibold uppercase tracking-wide" style={{ color }}>
            Your costliest habit
          </Text>
        ) : null}
        <View className="flex-row items-start gap-2">
          <Ionicons
            color={color}
            name={insight.tone === 'bad' ? 'trending-down' : 'trending-up'}
            size={headline ? 24 : 18}
          />
          <Text
            className={`flex-1 font-semibold text-neutral-900 dark:text-white ${headline ? 'text-xl' : 'text-base'}`}
          >
            {insight.title}
          </Text>
        </View>
        <Text className="text-sm text-neutral-700 dark:text-neutral-300">{insight.detail}</Text>
        {insight.smallSample ? (
          <Text className="text-xs text-neutral-500">Small sample: fewer than 10 trades in this group.</Text>
        ) : null}
        {insight.rule && onMakeRule ? (
          <Button size="sm" variant={ruleAdded ? 'secondary' : 'outline'} isDisabled={ruleAdded} onPress={onMakeRule}>
            {ruleAdded ? 'Added to my rules' : 'Make it one of my rules'}
          </Button>
        ) : null}
      </Card.Body>
    </Card>
  )
}

export function CoachUiStat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View className="flex-1 justify-between gap-1 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
      <Text className="text-xs text-neutral-500 dark:text-neutral-400">{label}</Text>
      <Text className="text-lg font-semibold text-neutral-900 dark:text-white" style={color ? { color } : undefined}>
        {value}
      </Text>
    </View>
  )
}
