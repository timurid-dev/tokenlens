import Ionicons from '@expo/vector-icons/Ionicons'
import { useQuery } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { Input } from 'heroui-native/input'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'

import { extractMint, fetchTrending } from '@/features/scan/data-access/scan-api'
import { useWatchlist } from '@/features/scan/data-access/watchlist'
import { ScanUiAttribution } from '@/features/scan/ui/scan-ui-attribution'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { usd } from '@/features/scan/util/assess'

export function ScanFeatureEntry() {
  const router = useRouter()
  const { tintColor, mutedColor } = useTheme()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const trending = useQuery({ queryKey: ['trending'], queryFn: fetchTrending, staleTime: 120_000 })
  const { items: watchlist } = useWatchlist()

  function open(raw: string) {
    const mint = extractMint(raw)
    if (!mint) {
      setError('That does not look like a Solana token address.')
      return
    }
    setError(null)
    router.push({ pathname: '/token/[mint]', params: { mint } })
  }

  return (
    <ShellUiPage>
      <View className="gap-1">
        <Text className="text-2xl font-bold text-neutral-900 dark:text-white">Check a token before you buy</Text>
        <Text className="text-base text-neutral-500 dark:text-neutral-400">
          Scan a QR code or paste a mint address. Tokenlens checks supply, freeze rights, liquidity, holders, selling
          and whether you can get out.
        </Text>
      </View>

      <Button size="lg" onPress={() => router.push('/scanner')}>
        <View className="flex-row items-center gap-2">
          <Ionicons color="white" name="qr-code-outline" size={20} />
          <Button.Label>Scan QR code</Button.Label>
        </View>
      </Button>

      <Card className="gap-3 p-4">
        <Card.Body className="gap-3">
          <Input
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setText}
            onSubmitEditing={() => open(text)}
            placeholder="Token mint address"
            returnKeyType="search"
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
              Paste and check
            </Button>
            <Button className="flex-1" isDisabled={!text.trim()} onPress={() => open(text)}>
              Check
            </Button>
          </View>
        </Card.Body>
      </Card>

      {watchlist.length > 0 ? (
        <View className="gap-2">
          <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Watching</Text>
          {watchlist.map((w) => (
            <Pressable
              key={w.mint}
              className="flex-row items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
              onPress={() => open(w.mint)}
            >
              <Text className="text-base text-neutral-900 dark:text-white">{w.symbol}</Text>
              <Text
                className="text-sm"
                style={{ color: w.level === 'risk' ? '#DC2626' : w.level === 'warn' ? '#D97706' : '#16A34A' }}
              >
                {w.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View className="gap-2">
        <View className="flex-row items-center gap-2">
          <Ionicons color={tintColor} name="flame-outline" size={18} />
          <Text className="text-lg font-semibold text-neutral-900 dark:text-white">Trending on Solana now</Text>
        </View>
        {trending.isLoading ? <Text style={{ color: mutedColor }}>Loading...</Text> : null}
        {trending.isError ? <Text className="text-sm text-red-600">Could not load trending pools.</Text> : null}
        {(trending.data ?? []).slice(0, 10).map((p) => (
          <Pressable
            key={p.mint}
            className="flex-row items-center justify-between rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
            onPress={() => open(p.mint)}
          >
            <Text className="flex-1 text-base text-neutral-900 dark:text-white" numberOfLines={1}>
              {p.name}
            </Text>
            <Text className="text-sm" style={{ color: mutedColor }}>
              {usd(p.volume24hUsd)} 24h
            </Text>
          </Pressable>
        ))}
      </View>
      <ScanUiAttribution />
    </ShellUiPage>
  )
}
