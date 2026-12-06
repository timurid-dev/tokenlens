import { test } from 'node:test'
import assert from 'node:assert/strict'

import { trendingTokens } from '../src/features/scan/util/trending.ts'

const STRK = 'HsRpHQn6VbyMs5b5j5SV6xQ2VvpvvCCzu19GjytVSCoz'
const JOB = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const SOL = 'So11111111111111111111111111111111111111112'

function pool(name, mint, volume) {
  return {
    attributes: { name, volume_usd: { h24: volume } },
    relationships: { base_token: { data: { id: `solana_${mint}` } } },
  }
}

test('trending lists each token once, in trending order', () => {
  const list = trendingTokens([
    pool('STRK / USDC', STRK, '1000000'),
    pool('JOB / SOL', JOB, '1300000'),
    pool('STRK / SOL', STRK, '877300'),
    pool('SOL / USDC', SOL, '9000000'),
    pool('BAD / SOL', 'not-an-address', '5'),
  ])
  assert.deepEqual(
    list.map((p) => [p.name, p.volume24hUsd]),
    [
      ['STRK / USDC', 1000000],
      ['JOB / SOL', 1300000],
    ],
  )
})
