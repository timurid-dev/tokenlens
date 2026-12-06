import { useMutation } from '@tanstack/react-query'
import { Button } from 'heroui-native/button'
import { Share, Text, View } from 'react-native'

import { reportText } from '@/features/scan/scan-feature-report'
import type { Verdict } from '@/features/scan/util/assess'
import { useSignText } from '@/features/wallet/data-access/use-sign-text'
import { formatError } from '@/features/wallet/util/format-error'

export function ScanFeatureSignReport({ mint, symbol, verdict }: { mint: string; symbol: string; verdict: Verdict }) {
  const signText = useSignText()
  const sign = useMutation({
    mutationFn: () => {
      const text = reportText(symbol, mint, verdict, new Date())
      return signText(() => text)
    },
  })

  return (
    <View className="gap-2">
      <Button variant="outline" isDisabled={sign.isPending} onPress={() => sign.mutate()}>
        {sign.isPending ? 'Waiting for wallet...' : 'Sign this report with my wallet'}
      </Button>
      {sign.isError ? <Text className="text-sm text-red-600">{formatError(sign.error)}</Text> : null}
      {sign.data ? (
        <View className="gap-2 rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
          <Text className="text-sm text-neutral-900 dark:text-white">Signed by {sign.data.signer}</Text>
          <Text className="text-sm" style={{ color: '#16A34A' }}>
            Signature verified on this device
          </Text>
          <Text className="text-xs text-neutral-500 dark:text-neutral-400" selectable>
            Signature {sign.data.signature}
          </Text>
          <Button
            size="sm"
            variant="outline"
            onPress={() =>
              void Share.share({
                message: `${sign.data.text}\n\nSigned by ${sign.data.signer}\nEd25519 signature (base58): ${sign.data.signature}`,
              })
            }
          >
            Share signed report
          </Button>
        </View>
      ) : null}
    </View>
  )
}
