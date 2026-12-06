import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { useRef, useState } from 'react'
import { Text, View } from 'react-native'

import { extractAddress } from '@/features/scan/util/address'

export function ScanFeatureCamera({ target = 'token' }: { target?: 'token' | 'wallet' }) {
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [message, setMessage] = useState<string | null>(null)
  const handled = useRef(false)

  if (!permission) return <View className="flex-1 bg-black" />

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-white p-6 dark:bg-black">
        <Text className="text-center text-base text-neutral-900 dark:text-white">
          Tokenlens needs the camera to read address QR codes. Images stay on your phone.
        </Text>
        <Button onPress={() => void requestPermission()}>Allow camera</Button>
      </View>
    )
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        facing="back"
        onBarcodeScanned={({ data }) => {
          if (handled.current) return
          const mint = extractAddress(data, target)
          if (!mint) {
            setMessage('This QR code has no Solana address in it.')
            return
          }
          handled.current = true
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
          if (target === 'wallet') router.replace({ pathname: '/report/[wallet]', params: { wallet: mint } })
          else router.replace({ pathname: '/token/[mint]', params: { mint } })
        }}
        style={{ flex: 1 }}
      />
      <View className="absolute bottom-10 left-0 right-0 items-center px-6">
        <Text className="rounded-xl bg-black/70 px-4 py-2 text-center text-white">
          {message ??
            (target === 'wallet'
              ? 'Point at a wallet address QR code'
              : 'Point at a QR code with a token address or a solana: link')}
        </Text>
      </View>
    </View>
  )
}
