import { useLocalSearchParams } from 'expo-router'

import { CoachFeatureReport } from '@/features/coach/coach-feature-report'
import { isAddress } from '@/features/scan/util/address'
import { ShellUiBadAddress } from '@/features/shell/ui/shell-ui-bad-address'

export default function Report() {
  const { wallet } = useLocalSearchParams<{ wallet: string }>()
  if (!isAddress(wallet ?? '')) return <ShellUiBadAddress />
  return <CoachFeatureReport key={wallet} wallet={wallet} />
}
