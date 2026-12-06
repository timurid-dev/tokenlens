import { useLocalSearchParams } from 'expo-router'

import { CoachFeaturePosition } from '@/features/coach/coach-feature-position'
import { isAddress } from '@/features/scan/util/address'
import { ShellUiBadAddress } from '@/features/shell/ui/shell-ui-bad-address'

export default function Position() {
  const { wallet, id } = useLocalSearchParams<{ wallet: string; id: string }>()
  if (!isAddress(wallet ?? '') || !id) return <ShellUiBadAddress />
  return <CoachFeaturePosition key={`${wallet}-${id}`} id={id} wallet={wallet} />
}
