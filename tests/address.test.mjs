import { test } from 'node:test'
import assert from 'node:assert/strict'

import { extractAddress, isAddress } from '../src/features/scan/util/address.ts'

const WALLET = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
const MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

test('a bare address is returned as is', () => {
  assert.equal(extractAddress(`  ${WALLET}\n`, 'wallet'), WALLET)
  assert.ok(isAddress(MINT))
})

test('a Solana Pay link gives the token when scanning tokens and the recipient when scanning wallets', () => {
  const uri = `solana:${WALLET}?amount=1&spl-token=${MINT}&label=Shop`
  assert.equal(extractAddress(uri, 'token'), MINT)
  assert.equal(extractAddress(uri, 'wallet'), WALLET)
  assert.equal(extractAddress(`solana:${WALLET}`, 'token'), WALLET)
  assert.equal(extractAddress('solana:https://example.com/pay', 'wallet'), null)
})

test('links are searched for a whole address, and longer base58 strings are not cut', () => {
  assert.equal(extractAddress(`https://solscan.io/token/${MINT}?cluster=mainnet`, 'token'), MINT)
  const signature = '5'.repeat(88)
  assert.equal(extractAddress(`https://solscan.io/tx/${signature}`, 'wallet'), null)
  assert.equal(extractAddress(signature, 'wallet'), null)
})
