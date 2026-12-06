import Ionicons from '@expo/vector-icons/Ionicons'
import { Text, View } from 'react-native'

import type { Check, Level } from '@/features/scan/util/assess'

export function levelColor(level: Level): string {
  if (level === 'risk') return '#DC2626'
  if (level === 'warn') return '#D97706'
  if (level === 'ok') return '#16A34A'
  return '#6B7280'
}

const ICON: Record<Level, keyof typeof Ionicons.glyphMap> = {
  risk: 'close-circle',
  warn: 'alert-circle',
  ok: 'checkmark-circle',
  unknown: 'help-circle',
}

export function ScanUiCheck({ check }: { check: Check }) {
  return (
    <View className="flex-row gap-3 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
      <Ionicons color={levelColor(check.level)} name={ICON[check.level]} size={22} />
      <View className="flex-1 gap-1">
        <Text className="text-base font-semibold text-neutral-900 dark:text-white">{check.title}</Text>
        <Text className="text-sm text-neutral-600 dark:text-neutral-300">{check.detail}</Text>
      </View>
    </View>
  )
}
