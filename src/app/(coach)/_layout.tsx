import { Stack } from 'expo-router/stack'

import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiHeaderTitle } from '@/features/shell/ui/shell-ui-page-header'

export default function CoachLayout() {
  const { foregroundColor, navigationHeaderOptions, tintColor } = useTheme()

  return (
    <Stack screenOptions={{ gestureEnabled: true, ...navigationHeaderOptions }}>
      <Stack.Screen
        name="index"
        options={{
          headerTitle: () => (
            <ShellUiHeaderTitle
              foregroundColor={foregroundColor}
              icon="analytics-outline"
              tintColor={tintColor}
              title="Tokenlens"
            />
          ),
          title: 'Tokenlens',
        }}
      />
      <Stack.Screen name="report/[wallet]" options={{ title: 'Trading report' }} />
      <Stack.Screen name="position/[wallet]/[id]" options={{ title: 'Trade' }} />
      <Stack.Screen name="rules" options={{ title: 'My rules' }} />
      <Stack.Screen name="scan-wallet" options={{ title: 'Scan wallet QR code', presentation: 'modal' }} />
    </Stack>
  )
}
