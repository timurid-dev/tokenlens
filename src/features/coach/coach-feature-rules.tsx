import Ionicons from '@expo/vector-icons/Ionicons'
import { useMutation } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useMemo } from 'react'
import { Pressable, Share, Text, View } from 'react-native'

import {
  addDraftRule,
  clearSignedRules,
  removeDraftRule,
  saveSignedRules,
  type SignedRules,
  useCoachState,
} from '@/features/coach/data-access/journal'
import { useWalletReport } from '@/features/coach/data-access/use-wallet-report'
import { BAD, GOOD } from '@/features/coach/ui/coach-ui-insight'
import { shortAddress } from '@/features/coach/util/format'
import { STOP_LOSS_PCT } from '@/features/coach/util/insights'
import { findBreaches, type Rule, rulesMessage, ruleText } from '@/features/coach/util/rules'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { ShellUiPage } from '@/features/shell/ui/shell-ui-page'
import { useSignText } from '@/features/wallet/data-access/use-sign-text'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { formatError } from '@/features/wallet/util/format-error'
import { LOCALE } from '@/features/core/util/locale'

const PRESETS: Rule[] = [
  { kind: 'maxRunUp', pct: 100 },
  { kind: 'minPoolAge', hours: 24 },
  { kind: 'cooldown' },
  { kind: 'noNight', from: 0, to: 6 },
  { kind: 'maxSize', usd: 500 },
  { kind: 'stopLoss', pct: STOP_LOSS_PCT },
]

function Breaches({ signed }: { signed: SignedRules }) {
  const router = useRouter()
  const { analysis, symbols, data } = useWalletReport(signed.wallet)
  const since = Math.floor(signed.signedAt / 1000)
  const breaches = useMemo(
    () => (analysis ? findBreaches(signed.rules, analysis.positions, analysis.ctx, since, analysis.outcomes) : []),
    [analysis, signed.rules, since],
  )
  const after = analysis ? analysis.positions.filter((p) => p.openT >= since).length : 0
  const broken = new Set(breaches.map((b) => b.positionId)).size
  if (data.isFetching && !analysis) return <Text className="text-sm text-neutral-500">Checking your trades...</Text>
  if (!analysis) return null
  return (
    <Card className="p-4">
      <Card.Body className="gap-2">
        <Card.Title>Since you signed</Card.Title>
        <Text className="text-sm text-neutral-700 dark:text-neutral-300">
          {after === 0
            ? 'No new trades yet. Every trade from now on is checked against these rules.'
            : `${after} ${after === 1 ? 'trade' : 'trades'}, ${broken === 0 ? 'none broke a rule' : `${broken} broke a rule`}.`}
        </Text>
        {breaches.slice(0, 20).map((b) => {
          const p = analysis.positions.find((x) => x.id === b.positionId)
          if (!p) return null
          return (
            <Pressable
              key={`${b.positionId}-${b.rule.kind}`}
              className="rounded-xl border border-neutral-200 px-3 py-2 dark:border-neutral-800"
              onPress={() =>
                router.push({ pathname: '/position/[wallet]/[id]', params: { wallet: signed.wallet, id: p.id } })
              }
            >
              <Text className="text-sm font-medium" style={{ color: BAD }}>
                {symbols[p.mint] ?? shortAddress(p.mint)} · {new Date(p.openT * 1000).toLocaleDateString(LOCALE)}
              </Text>
              <Text className="text-xs text-neutral-500">{ruleText(b.rule)}</Text>
            </Pressable>
          )
        })}
      </Card.Body>
    </Card>
  )
}

export function CoachFeatureRules() {
  const { tintColor } = useTheme()
  const wallet = useMobileWallet()
  const { drafts, signed } = useCoachState()
  const address = wallet.account ? String(wallet.account.address) : null
  const mine = address ? signed[address] : undefined
  const pending = mine ? drafts.filter((d) => !mine.rules.some((r) => JSON.stringify(r) === JSON.stringify(d))) : []
  const signText = useSignText()

  const sign = useMutation({
    mutationFn: async () => {
      if (drafts.length === 0) throw new Error('Add at least one rule first')
      const rules = drafts
      const signedAt = new Date()
      const { signer, text, signature } = await signText((who) => rulesMessage(who, rules, signedAt))
      const result: SignedRules = {
        wallet: signer,
        rules,
        message: text,
        signature,
        signer,
        signedAt: signedAt.getTime(),
        verified: true,
      }
      saveSignedRules(result)
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      return result
    },
    onError: () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  })

  return (
    <ShellUiPage>
      <Text className="text-base text-neutral-500 dark:text-neutral-400">
        Pick a few rules, sign them with your wallet, and Tokenlens checks every new trade against them. Signing is
        free: it is a message signature, not a transaction.
      </Text>

      {!wallet.account ? (
        <WalletUiConnectButton connect={wallet.connect} size="lg">
          Connect wallet
        </WalletUiConnectButton>
      ) : null}

      {mine ? (
        <>
          {pending.length > 0 ? (
            <Card className="p-4">
              <Card.Body className="gap-2">
                <Card.Title>New rules to sign</Card.Title>
                {pending.map((r) => (
                  <Text key={r.kind} className="text-sm text-neutral-800 dark:text-neutral-200">
                    {ruleText(r)}
                  </Text>
                ))}
                <Text className="text-xs text-neutral-500">
                  Signing again replaces the set below with all {drafts.length} of your rules.
                </Text>
                <Button isDisabled={sign.isPending} onPress={() => sign.mutate()}>
                  {sign.isPending ? 'Waiting for wallet...' : 'Sign the updated set'}
                </Button>
                {sign.isError ? <Text className="text-sm text-red-600">{formatError(sign.error)}</Text> : null}
              </Card.Body>
            </Card>
          ) : null}
          <Card className="p-4" style={{ borderColor: mine.verified ? GOOD : BAD, borderWidth: 1 }}>
            <Card.Body className="gap-2">
              <Card.Title>Signed {new Date(mine.signedAt).toLocaleString(LOCALE)}</Card.Title>
              {mine.rules.map((r, i) => (
                <Text key={r.kind} className="text-sm text-neutral-800 dark:text-neutral-200">
                  {i + 1}. {ruleText(r)}
                </Text>
              ))}
              <Text className="text-sm" style={{ color: mine.verified ? GOOD : BAD }}>
                {mine.verified ? 'Signature verified on this phone' : 'Signature did not verify'}
              </Text>
              <Text className="text-xs text-neutral-500" selectable>
                Signer {mine.signer}
                {'\n'}Ed25519 signature {mine.signature}
              </Text>
              <View className="flex-row gap-2">
                <Button
                  className="flex-1"
                  size="sm"
                  variant="outline"
                  onPress={() =>
                    void Share.share({
                      message: `${mine.message}\n\nSigner: ${mine.signer}\nEd25519 signature (base58): ${mine.signature}`,
                    })
                  }
                >
                  Share
                </Button>
                <Button className="flex-1" size="sm" variant="outline" onPress={() => clearSignedRules(mine.wallet)}>
                  Write new rules
                </Button>
              </View>
            </Card.Body>
          </Card>
          <Breaches signed={mine} />
        </>
      ) : (
        <>
          <Card className="p-4">
            <Card.Body className="gap-2">
              <Card.Title>Rules to sign</Card.Title>
              {drafts.length === 0 ? (
                <Text className="text-sm text-neutral-500">
                  No rules yet. Add one below, or tap “Make it one of my rules” on a pattern in a report.
                </Text>
              ) : null}
              {drafts.map((r) => (
                <View key={r.kind} className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm text-neutral-800 dark:text-neutral-200">{ruleText(r)}</Text>
                  <Button size="sm" variant="ghost" onPress={() => removeDraftRule(r.kind)}>
                    Remove
                  </Button>
                </View>
              ))}
            </Card.Body>
          </Card>

          <View className="gap-2">
            <Text className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">Add a rule</Text>
            <View className="gap-2">
              {PRESETS.filter((p) => !drafts.some((d) => d.kind === p.kind)).map((p) => (
                <Pressable
                  key={p.kind}
                  accessibilityLabel={`Add rule: ${ruleText(p)}`}
                  accessibilityRole="button"
                  className="min-h-12 flex-row items-center gap-3 rounded-xl border border-neutral-200 px-4 py-3 dark:border-neutral-800"
                  onPress={() => addDraftRule(p)}
                >
                  <Ionicons color={tintColor} name="add-circle-outline" size={22} />
                  <Text className="flex-1 text-base text-neutral-900 dark:text-white">{ruleText(p)}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Button size="lg" isDisabled={drafts.length === 0 || sign.isPending} onPress={() => sign.mutate()}>
            {sign.isPending ? 'Waiting for wallet...' : 'Sign my rules with my wallet'}
          </Button>
          {sign.isError ? <Text className="text-sm text-red-600">{formatError(sign.error)}</Text> : null}
        </>
      )}
    </ShellUiPage>
  )
}
