import Ionicons from '@expo/vector-icons/Ionicons'
import * as Clipboard from 'expo-clipboard'
import { InputGroup } from 'heroui-native/input-group'
import { Pressable, Text, View } from 'react-native'

import { type AddressKind, extractAddress, maskAddressInput } from '@/features/scan/util/address'
import { useTheme } from '@/features/shell/data-access/use-theme'

export function ShellUiAddressField({
  kind,
  value,
  placeholder,
  error,
  onChange,
  onError,
  onSubmit,
  onScan,
}: {
  kind: AddressKind
  value: string
  placeholder: string
  error: string | null
  onChange: (value: string) => void
  onError: (message: string | null) => void
  onSubmit: (address: string) => void
  onScan?: () => void
}) {
  const { mutedColor, tintColor } = useTheme()

  async function paste() {
    const found = extractAddress(await Clipboard.getStringAsync(), kind)
    if (!found) {
      onError('There is no Solana address in the clipboard.')
      return
    }
    onError(null)
    onChange(found)
    onSubmit(found)
  }

  return (
    <View className="gap-1">
      <InputGroup>
        <InputGroup.Input
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(next) => {
            const masked = maskAddressInput(value, next, kind)
            if (masked === null) {
              onError('The pasted text has no Solana address in it.')
              return
            }
            onError(null)
            onChange(masked)
          }}
          onSubmitEditing={() => onSubmit(value)}
          placeholder={placeholder}
          returnKeyType="go"
          value={value}
        />
        <InputGroup.Suffix className="flex-row items-center">
          {value ? (
            <Pressable
              accessibilityLabel="Clear"
              accessibilityRole="button"
              className="h-11 w-11 items-center justify-center"
              onPress={() => {
                onError(null)
                onChange('')
              }}
            >
              <Ionicons color={mutedColor} name="close-circle" size={20} />
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" className="h-11 justify-center px-3" onPress={() => void paste()}>
              <Text className="text-base font-semibold" style={{ color: tintColor }}>
                Paste
              </Text>
            </Pressable>
          )}
          {onScan ? (
            <Pressable
              accessibilityLabel="Scan QR code"
              accessibilityRole="button"
              className="h-11 w-11 items-center justify-center"
              onPress={onScan}
            >
              <Ionicons color={tintColor} name="qr-code-outline" size={22} />
            </Pressable>
          ) : null}
        </InputGroup.Suffix>
      </InputGroup>
      {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
    </View>
  )
}
