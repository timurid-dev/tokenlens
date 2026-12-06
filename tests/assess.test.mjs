import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  assess,
  checkAge,
  checkAuthorities,
  checkConcentration,
  checkExit,
  checkFlow,
  checkLiquidity,
  usd,
} from '../src/features/scan/util/assess.ts'

const now = new Date('2026-12-06T12:00:00Z')

function pool(over = {}) {
  return {
    name: 'X / SOL',
    dex: 'raydium',
    reserveUsd: 500_000,
    createdAt: '2026-01-01T00:00:00Z',
    volume24hUsd: 200_000,
    priceChange24h: 2,
    h1: { buys: 40, sells: 35, buyers: 20, sellers: 18 },
    ...over,
  }
}

const cleanInfo = {
  mint_authority: 'no',
  freeze_authority: 'no',
  is_honeypot: 'unknown',
  gt_score: 80,
  holders: { count: 12000, distribution_percentage: { top_10: '18.5' } },
}

test('usd formats magnitudes', () => {
  assert.equal(usd(950), '$950')
  assert.equal(usd(12_345), '$12.3K')
  assert.equal(usd(4_200_000), '$4.2M')
  assert.equal(usd(NaN), '?')
})

test('active mint and freeze authorities are red flags', () => {
  const [mint, freeze] = checkAuthorities({ mint_authority: 'yes', freeze_authority: 'yes' })
  assert.equal(mint.level, 'risk')
  assert.equal(freeze.level, 'risk')
})

test('missing authority data is unknown, not ok', () => {
  const [mint, freeze] = checkAuthorities(null)
  assert.equal(mint.level, 'unknown')
  assert.equal(freeze.level, 'unknown')
})

test('liquidity thresholds', () => {
  assert.equal(checkLiquidity([]).level, 'risk')
  assert.equal(checkLiquidity([pool({ reserveUsd: 5_000 })]).level, 'risk')
  assert.equal(checkLiquidity([pool({ reserveUsd: 50_000 })]).level, 'warn')
  assert.equal(checkLiquidity([pool({ reserveUsd: 60_000 }), pool({ reserveUsd: 60_000 })]).level, 'ok')
})

test('pool age uses the oldest pool', () => {
  const fresh = pool({ createdAt: '2026-12-06T08:00:00Z' })
  assert.equal(checkAge([fresh], now).level, 'risk')
  assert.equal(checkAge([fresh, pool({ createdAt: '2026-12-02T00:00:00Z' })], now).level, 'warn')
  assert.equal(checkAge([fresh, pool()], now).level, 'ok')
  assert.equal(checkAge([pool({ createdAt: null })], now).level, 'unknown')
})

test('holder concentration thresholds', () => {
  const c = (top) => checkConcentration({ holders: { distribution_percentage: { top_10: top } } }).level
  assert.equal(c('62.0'), 'risk')
  assert.equal(c('41.0'), 'warn')
  assert.equal(c('20.0'), 'ok')
  assert.equal(checkConcentration({}).level, 'unknown')
})

test('flow flags heavy selling and collapsing price', () => {
  assert.equal(checkFlow([pool({ h1: { buys: 10, sells: 60, buyers: 5, sellers: 30 } })]).level, 'warn')
  assert.equal(checkFlow([pool({ priceChange24h: -70 })]).level, 'risk')
  assert.equal(checkFlow([pool({ volume24hUsd: 300, h1: { buys: 1, sells: 1, buyers: 1, sellers: 1 } })]).level, 'warn')
  assert.equal(checkFlow([pool()]).level, 'ok')
})

test('exit check', () => {
  assert.equal(checkExit(null).level, 'unknown')
  assert.equal(checkExit({ routeFound: false, priceImpactPct: null, sellUsd: 100 }).level, 'risk')
  assert.equal(checkExit({ routeFound: true, priceImpactPct: 25, sellUsd: 100 }).level, 'risk')
  assert.equal(checkExit({ routeFound: true, priceImpactPct: 4, sellUsd: 100 }).level, 'warn')
  assert.equal(checkExit({ routeFound: true, priceImpactPct: 0.02, sellUsd: 100 }).level, 'ok')
  assert.match(
    checkExit({ routeFound: true, priceImpactPct: 0.02, sellUsd: 100 }).detail,
    /move the price by less than 0\.1%/,
  )
  assert.match(checkExit({ routeFound: true, priceImpactPct: 4, sellUsd: 100 }).detail, /move the price by about 4\.0%/)
})

test('verdict counts red flags and sorts them first', () => {
  const v = assess({
    info: { ...cleanInfo, mint_authority: 'yes' },
    pools: [pool({ reserveUsd: 4_000 })],
    exit: { routeFound: true, priceImpactPct: 1, sellUsd: 100 },
    now,
  })
  assert.equal(v.level, 'risk')
  assert.equal(v.label, '2 red flags')
  assert.equal(v.checks[0].level, 'risk')
  assert.equal(v.checks[1].level, 'risk')
})

test('a clean token gets no red flags', () => {
  const v = assess({
    info: cleanInfo,
    pools: [pool()],
    exit: { routeFound: true, priceImpactPct: 0.05, sellUsd: 100 },
    now,
  })
  assert.equal(v.level, 'ok')
  assert.equal(v.label, 'No red flags found')
})

test('honeypot flag appears only when flagged', () => {
  const flagged = assess({ info: { ...cleanInfo, is_honeypot: 'yes' }, pools: [pool()], exit: null, now })
  assert.ok(flagged.checks.some((c) => c.id === 'honeypot' && c.level === 'risk'))
  const clean = assess({ info: cleanInfo, pools: [pool()], exit: null, now })
  assert.ok(!clean.checks.some((c) => c.id === 'honeypot'))
})
