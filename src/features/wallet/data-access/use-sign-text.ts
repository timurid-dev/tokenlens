import {
  type Address,
  getBase58Decoder,
  getPublicKeyFromAddress,
  type SignatureBytes,
  verifySignature,
} from '@solana/kit'
import { MobileWalletProviderContext, transact, useAuthorization } from '@wallet-ui/react-native-kit'
import { useCallback, useContext } from 'react'

export interface SignedText {
  signer: string
  text: string
  signature: string
}

async function findSignature(signer: Address, out: Uint8Array, message: Uint8Array): Promise<SignatureBytes | null> {
  const key = await getPublicKeyFromAddress(signer)
  const candidates =
    out.length === 64 ? [out] : out.length === message.length + 64 ? [out.slice(message.length), out.slice(0, 64)] : []
  for (const c of candidates) {
    if (await verifySignature(key, c as SignatureBytes, message)) return c as SignatureBytes
  }
  return null
}

export function useSignText() {
  const ctx = useContext(MobileWalletProviderContext)
  const { authorizeSession } = useAuthorization(ctx)
  return useCallback(
    async (build: (signer: string) => string): Promise<SignedText> =>
      await transact(async (wallet) => {
        const account = await authorizeSession(wallet)
        const signer = String(account.address)
        const text = build(signer)
        const message = new TextEncoder().encode(text)
        const [out] = await wallet.signMessages({ addresses: [account.addressBase64], payloads: [message] })
        const signature = out ? await findSignature(account.address, out, message) : null
        if (!signature)
          throw new Error('The wallet signature does not match this account and message. Nothing was saved.')
        return { signer, text, signature: getBase58Decoder().decode(signature) }
      }),
    [authorizeSession],
  )
}
