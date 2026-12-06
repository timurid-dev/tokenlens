import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Clipboard from 'expo-clipboard'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Chip } from 'heroui-native/chip'
import { Input } from 'heroui-native/input'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { DEMO_WALLETS } from '@/features/coach/data-access/demo-wallets'
import { forgetWallet, useCoachState } from '@/features/coach/data-access/journal'
import { shortAddress } from '@/features/coach/util/format'
import { extractAddress } from '@/features/scan/util/address'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useGetPrimarySkrDomain } from '@/features/wallet/data-access/use-get-primary-skr-domain'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import type { Account } from '@wallet-ui/react-native-kit'

function MyWallet({ account, onOpen, onRules }: { account: Account; onOpen: () => void; onRules: () => void }) {
  const { data: skr } = useGetPrimarySkrDomain(account.address)
  const { data: seeker } = useHasSeekerGenesisToken(account.address)
  return (
    <Card className="p-4">
      <Card.Body className="gap-3">
        <View className="flex-row items-center justify-between">
          <Card.Title>{skr ?? shortAddress(String(account.address))}</Card.Title>
          {seeker ? (
            <Chip color="success" size="sm" variant="soft">
              Seeker Genesis holder
            </Chip>
          ) : null}
        </View>
        <Button onPress={onOpen}>Analyze my trades</Button>
        <Button variant="outline" onPress={onRules}>
          My trading rules
        </Button>
      </Card.Body>
    </Card>
  )
}

export function CoachFeatureHome() {
  const router = useRouter()
  const { mutedColor, tintColor } = useTheme()
  const { account, connect } = useMobileWallet()
  const { recent } = useCoachState()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  function open(raw: string) {
    const wallet = extractAddress(raw, 'wallet')
    if (!wallet) {
      setError('That does not look like a Solana wallet address.')
      return
    }
    setError(null)
    router.push({ pathname: '/report/[wallet]', params: { wallet } })
  }

  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-2xl font-bold text-neutral-900 dark:text-white">Learn from your own trades</Text>
        <Text className="text-base text-neutral-500 dark:text-neutral-400">
          Tokenlens reads the last 90 days of a wallet’s swaps on Solana and shows which habits made money and which
          lost it.
        </Text>
      </View>

      {account ? (
        <MyWallet
          account={account}
          onOpen={() => open(String(account.address))}
          onRules={() => router.push('/rules')}
        />
      ) : (
        <Card className="p-4">
          <Card.Body className="gap-3">
            <Card.Title>Your wallet</Card.Title>
            <Card.Description>Connect to analyze your own trades and sign your trading rules.</Card.Description>
            <WalletUiConnectButton connect={connect} size="lg">
              Connect wallet
            </WalletUiConnectButton>
          </Card.Body>
        </Card>
      )}

      <Card className="p-4">
        <Card.Body className="gap-3">
          <Card.Title>Any wallet</Card.Title>
          <Input
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setText}
            onSubmitEditing={() => open(text)}
            placeholder="Solana wallet address"
            returnKeyType="go"
            value={text}
          />
          {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
          <View className="flex-row gap-2">
            <Button
              className="flex-1"
              variant="outline"
              onPress={async () => {
                const clip = await Clipboard.getStringAsync()
                setText(clip)
                open(clip)
              }}
            >
              Paste
            </Button>
            <Button className="flex-1" variant="outline" onPress={() => router.push('/scan-wallet')}>
              <View className="flex-row items-center gap-2">
                <Ionicons color={tintColor} name="qr-code-outline" size={18} />
                <Button.Label>Scan QR</Button.Label>
              </View>
            </Button>
            <Button className="flex-1" isDisabled={!text.trim()} onPress={() => open(text)}>
              Analyze
            </Button>
          </View>
        </Card.Body>
      </Card>

      <View className="gap-2">
        <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Try a public trader wallet</Text>
        <Text className="text-sm" style={{ color: mutedColor }}>
          Real wallets picked from recent Solana trades. Live data, no names.
        </Text>
        {DEMO_WALLETS.map((d) => (
          <Pressable
            key={d.address}
            className="flex-row items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
            onPress={() => open(d.address)}
          >
            <View className="flex-1">
              <Text className="text-base text-neutral-900 dark:text-white">{d.label}</Text>
              <Text className="text-xs" style={{ color: mutedColor }}>
                {shortAddress(d.address)}
              </Text>
            </View>
            <Ionicons color={mutedColor} name="chevron-forward" size={18} />
          </Pressable>
        ))}
      </View>

      {recent.length > 0 ? (
        <View className="gap-2">
          <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Recent</Text>
          {recent.map((r) => (
            <Pressable
              key={r.wallet}
              className="flex-row items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
              onLongPress={() => forgetWallet(r.wallet)}
              onPress={() => open(r.wallet)}
            >
              <Text className="flex-1 text-base text-neutral-900 dark:text-white">
                {r.label ?? shortAddress(r.wallet)}
              </Text>
              <Text className="text-xs" style={{ color: mutedColor }}>
                {new Date(r.openedAt).toLocaleDateString()}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <ScanUiAttribution />
    </ShellUiPage>
  )
}
