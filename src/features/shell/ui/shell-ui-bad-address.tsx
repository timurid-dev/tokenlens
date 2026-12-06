import { Text } from 'react-native'

import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'

export function ShellUiBadAddress() {
  return (
    <ShellUiPage centered>
      <Text className="text-center text-base text-neutral-700 dark:text-neutral-300">
        This link does not contain a valid Solana address.
      </Text>
    </ShellUiPage>
  )
}
