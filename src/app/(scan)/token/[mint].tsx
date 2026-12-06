import { useLocalSearchParams } from 'expo-router'

import { ScanFeatureReport } from '@/features/scan/scan-feature-report'
import { isAddress } from '@/features/scan/util/address'
import { ShellUiBadAddress } from '@/features/shell/ui/shell-ui-bad-address'

export default function TokenReport() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  if (!isAddress(mint ?? '')) return <ShellUiBadAddress />
  return <ScanFeatureReport key={mint} mint={mint} />
}
