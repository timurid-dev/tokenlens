import * as Linking from 'expo-linking'
import { Pressable, Text } from 'react-native'

const URL = 'https://www.coingecko.com/en/api?utm_source=tokenlens&utm_medium=referral'

export function ScanUiAttribution({ label = 'On-chain data powered by Coingecko API' }: { label?: string }) {
  return (
    <Pressable accessibilityRole="link" className="items-center py-2" onPress={() => void Linking.openURL(URL)}>
      <Text className="text-xs text-neutral-500 underline dark:text-neutral-400">{label}</Text>
    </Pressable>
  )
}
