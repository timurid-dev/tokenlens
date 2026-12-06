import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

export default function ScanLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="scan-outline"
              tintColor={tintColor}
              title="Token check"
            />
          ),
          title: 'Token check',
        }}
      />
      <Stack.Screen name="scanner" options={{ title: 'Scan QR code', presentation: 'modal' }} />
      <Stack.Screen name="token/[mint]" options={{ title: 'Token check' }} />
    </Stack>
  )
}
