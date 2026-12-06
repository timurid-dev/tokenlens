import { test } from 'node:test'
import assert from 'node:assert/strict'

import { analyze } from '../src/features/coach/util/analyze.ts'
import { entryContexts, localHour, poolAgeAt, runUp } from '../src/features/coach/util/entry.ts'
import { findInsights, heldLosers, roundSizeUp, scored } from '../src/features/coach/util/insights.ts'
import { outcome, outcomes } from '../src/features/coach/util/outcome.ts'
import { buildPositions } from '../src/features/coach/util/positions.ts'
import { breaksRule, findBreaches, rulesMessage, ruleText } from '../src/features/coach/util/rules.ts'
import { summarizePnl } from '../src/features/coach/util/summary.ts'
import { rankTest } from '../src/features/coach/util/stats.ts'
import { isCash, SOL_MINT, toLegs } from '../src/features/coach/util/trades.ts'

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const T0 = 1790000000
let txn = 0

function buy(mint, usd, tokens, t, pool = `pool-${mint}`) {
  txn += 1
  return {
    t,
    kind: 'buy',
    pool,
    dex: 'x',
    inMint: SOL_MINT,
    outMint: mint,
    inAmount: usd / 200,
    outAmount: tokens,
    inPrice: 200,
    outPrice: usd / tokens,
    usd,
    tx: `tx${txn}`,
  }
}

function sell(mint, usd, tokens, t, pool = `pool-${mint}`) {
  txn += 1
  return {
    t,
    kind: 'sell',
    pool,
    dex: 'x',
    inMint: mint,
    outMint: SOL_MINT,
    inAmount: tokens,
    outAmount: usd / 200,
    inPrice: usd / tokens,
    outPrice: 200,
    usd,
    tx: `tx${txn}`,
  }
}

test('cash swaps are ignored and a buy is the non-cash side', () => {
  const legs = toLegs([
    { ...buy('A', 100, 1000, T0), kind: 'sell' },
    {
      t: T0,
      kind: 'sell',
      pool: 'p',
      dex: 'x',
      inMint: SOL_MINT,
      outMint: USDC,
      inAmount: 1,
      outAmount: 200,
      inPrice: 200,
      outPrice: 1,
      usd: 200,
      tx: 'cash',
    },
  ])
  assert.equal(legs.length, 1)
  assert.equal(legs[0].side, 'buy')
  assert.equal(legs[0].mint, 'A')
})

test('liquid staking tokens such as hSOL and stSOL count as cash', () => {
  assert.equal(isCash('he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A'), true)
  assert.equal(isCash('7dHbWXmci3dT8UFYWYZweBLXgycu7Y3iL6trKn1Y7ARj'), true)
  assert.equal(isCash('DVdWuNK8ncn79B6z8nCiwcNAiwyFcmBPfChgxJGTpump'), false)
})

test('a routing hop through another token inside one transaction is netted out', () => {
  const legs = toLegs([
    {
      t: T0,
      kind: 'sell',
      pool: 'p1',
      dex: 'x',
      inMint: 'A',
      outMint: 'JUP',
      inAmount: 50,
      outAmount: 10,
      inPrice: 2,
      outPrice: 10,
      usd: 100,
      tx: 'hop',
    },
    {
      t: T0,
      kind: 'buy',
      pool: 'p2',
      dex: 'x',
      inMint: 'JUP',
      outMint: 'B',
      inAmount: 10,
      outAmount: 400,
      inPrice: 10,
      outPrice: 0.25,
      usd: 100,
      tx: 'hop',
    },
  ])
  assert.deepEqual(legs.map((l) => `${l.side}:${l.mint}`).sort(), ['buy:B', 'sell:A'])
})

test('positions use average cost and close when only dust is left', () => {
  const { positions, unmatchedSells } = buildPositions(
    toLegs([
      buy('A', 100, 1000, T0),
      buy('A', 300, 1000, T0 + 60),
      sell('A', 150, 1000, T0 + 120),
      sell('A', 90, 995, T0 + 180),
    ]),
  )
  assert.equal(unmatchedSells, 0)
  assert.equal(positions.length, 1)
  const p = positions[0]
  assert.equal(p.status, 'closed')
  assert.equal(p.closeT, T0 + 180)
  assert.equal(p.buys, 2)
  assert.ok(Math.abs(p.realizedUsd - (240 - 400)) < 1e-9)
})

test('a sell with nothing bought in the window is not counted as a position', () => {
  const book = buildPositions(toLegs([sell('A', 50, 10, T0), buy('B', 10, 10, T0 + 1)]))
  assert.equal(book.unmatchedSells, 1)
  assert.equal(book.unmatchedSellUsd, 50)
  assert.equal(book.positions.length, 1)
  assert.equal(book.positions[0].status, 'open')
})

test('buying again after a full exit opens a new position', () => {
  const { positions } = buildPositions(
    toLegs([buy('A', 10, 10, T0), sell('A', 20, 10, T0 + 10), buy('A', 10, 10, T0 + 20)]),
  )
  assert.equal(positions.length, 2)
  assert.equal(positions[0].realizedUsd, 10)
  assert.equal(positions[1].status, 'open')
})

test('run-up compares the entry price with the price 24 hours earlier, without later candles', () => {
  const H = 3600
  const candles = [
    [T0 - 30 * H, 0.1, 0.1, 0.1, 0.1, 1],
    [T0 - 24 * H, 1, 1, 1, 1, 1],
    [T0 - 2 * H, 2, 2, 2, 2, 1],
    [T0, 9, 9, 9, 9, 1],
  ]
  const r = runUp(candles, T0 + 60, 3)
  assert.equal(Math.round(r.pct), 200)
  assert.equal(r.sinceLaunch, false)
  const young = runUp([[T0 - 3 * H, 1, 1, 1, 1, 1]], T0, 1.5)
  assert.equal(Math.round(young.pct), 50)
  assert.equal(young.sinceLaunch, true)
  assert.equal(runUp([], T0, 1).pct, null)
})

test('pool age, local hour and the after-loss flag', () => {
  assert.equal(poolAgeAt({ address: 'p', name: '', created: T0 - 7200, base: null, quote: null }, T0), 2)
  assert.equal(poolAgeAt({ address: 'p', name: '', created: T0 + 1, base: null, quote: null }, T0), null)
  assert.equal(localHour(Date.UTC(2026, 0, 1, 22, 30) / 1000, 360), 4)
  const { positions } = buildPositions(
    toLegs([
      buy('A', 100, 10, T0),
      sell('A', 50, 10, T0 + 60),
      buy('B', 10, 10, T0 + 600),
      buy('C', 10, 10, T0 + 4000),
    ]),
  )
  const ctx = entryContexts(positions, {}, {}, 0)
  const byMint = Object.fromEntries(positions.map((p) => [p.mint, ctx[p.id]]))
  assert.equal(byMint.A.afterLoss, false)
  assert.equal(byMint.B.afterLoss, true)
  assert.equal(byMint.C.afterLoss, false)
})

function closedSet(spec) {
  const trades = []
  let t = T0
  spec.forEach(([mint, win, hold, poolAgeH], i) => {
    const m = `${mint}${i}`
    trades.push(buy(m, 100, 100, t, `pool-${m}`))
    trades.push(sell(m, win ? 150 : 40, 100, t + hold, `pool-${m}`))
    t += 7200
  })
  return trades
}

function poolsFor(positions, ageOf) {
  return Object.fromEntries(
    positions.map((p) => [
      p.pool,
      { address: p.pool, name: '', created: p.openT - ageOf(p.mint) * 3600, base: p.mint, quote: SOL_MINT },
    ]),
  )
}

function scoredSet(spec, ageOf) {
  const { positions } = buildPositions(toLegs(closedSet(spec)))
  const ctx = entryContexts(positions, poolsFor(positions, ageOf), {}, 0)
  return scored(positions, ctx, outcomes(positions, {}, T0 + 100 * 86400))
}

test('the rank test matches the reference value for two separated samples', () => {
  const t = rankTest([1, 2, 3, 4, 5], [6, 7, 8, 9, 10])
  assert.equal(t.superiority, 0)
  assert.ok(Math.abs(t.p - 0.01219) < 0.0001)
  assert.ok(Math.abs(rankTest([6, 7, 8, 9, 10], [1, 2, 3, 4, 5]).p - t.p) < 1e-12)
  assert.deepEqual(rankTest([5, 5, 5], [5, 5, 5]), { superiority: 0.5, p: 1 })
})

test('an insight needs a clear difference in results on five or more trades per side', () => {
  const spec = []
  for (let i = 0; i < 8; i++) spec.push(['N', i === 0, 3000])
  for (let i = 0; i < 8; i++) spec.push(['O', i < 7, 3000])
  const items = scoredSet(spec, (m) => (m.startsWith('N') ? 2 : 100))
  const fresh = findInsights(items).find((i) => i.id === 'new-pool')
  assert.ok(fresh)
  assert.equal(fresh.tone, 'bad')
  assert.equal(fresh.group.n, 8)
  assert.equal(fresh.group.wins, 1)
  assert.equal(fresh.rest.wins, 7)
  assert.equal(fresh.smallSample, true)
  assert.deepEqual(fresh.rule, { kind: 'minPoolAge', hours: 24 })
  assert.match(
    fresh.detail,
    /^Median result -60% vs \+50% on your other trades\. 1 of 8 made money \(13% vs 88%\)\. Total on these: /,
  )
  assert.equal(
    findInsights(items.slice(0, 12)).find((i) => i.id === 'new-pool'),
    undefined,
  )
})

test('one win in six against four in six is too weak to report', () => {
  const spec = []
  for (let i = 0; i < 6; i++) spec.push(['N', i === 0, 3000])
  for (let i = 0; i < 6; i++) spec.push(['O', i < 4, 3000])
  const items = scoredSet(spec, (m) => (m.startsWith('N') ? 2 : 100))
  assert.equal(
    findInsights(items).find((i) => i.id === 'new-pool'),
    undefined,
  )
})

test('nested pool age checks report only one of the two', () => {
  const spec = []
  for (let i = 0; i < 8; i++) spec.push(['N', false, 3000])
  for (let i = 0; i < 8; i++) spec.push(['O', true, 3000])
  const items = scoredSet(spec, (m) => (m.startsWith('N') ? 0.5 : 100))
  const ids = findInsights(items).map((i) => i.id)
  assert.equal(ids.filter((id) => id === 'new-pool' || id === 'launch-hour').length, 1)
})

test('the big bet threshold rounds up so equal sizes are not counted as bigger', () => {
  assert.equal(roundSizeUp(24.3), 25)
  assert.equal(roundSizeUp(141), 150)
  assert.equal(roundSizeUp(1234), 1300)
  assert.equal(roundSizeUp(0.2), 1)
})

function heldSet(kept, sold, winners) {
  const trades = []
  const prices = {}
  let t = T0
  for (let i = 0; i < kept; i++) {
    trades.push(buy(`K${i}`, 100, 100, t))
    prices[`K${i}`] = 0.2
    t += 600
  }
  for (let i = 0; i < sold; i++) {
    trades.push(buy(`S${i}`, 100, 100, t), sell(`S${i}`, 40, 100, t + 60))
    t += 600
  }
  for (let i = 0; i < winners; i++) {
    trades.push(buy(`W${i}`, 100, 100, t), sell(`W${i}`, 300, 100, t + 60))
    t += 600
  }
  return analyze({ trades, pools: {}, candles: {}, prices, tags: {}, tzOffsetMin: 0, now: T0 + 3 * 86400 })
}

test('keeping tokens that are down is reported when they carry a real share of the loss', () => {
  const a = heldSet(5, 5, 2)
  const held = a.insights.find((i) => i.id === 'held-losers')
  assert.ok(held)
  assert.equal(held.tone, 'bad')
  assert.equal(held.group.n, 5)
  assert.ok(Math.abs(held.group.pnl + 400) < 1e-9)
  assert.deepEqual(held.rule, { kind: 'stopLoss', pct: 50 })
  assert.match(held.detail, /^You still hold 5 tokens bought more than a day ago that are now down a median 80%\. /)
  assert.match(
    held.detail,
    /57% of what you lost on these trades\. Losing trades you did sell ended at a median -60%\.$/,
  )
  assert.equal(a.habit.id, 'held-losers')
  assert.equal(
    heldSet(4, 5, 2).insights.find((i) => i.id === 'held-losers'),
    undefined,
  )
  const items = scored(heldSet(5, 40, 0).positions, heldSet(5, 40, 0).ctx, heldSet(5, 40, 0).outcomes)
  assert.equal(heldLosers(items), null)
})

test('a group that wins more often but has a worse median trade is not reported', () => {
  const trades = []
  let t = T0
  const add = (m, inUsd, outUsd, age) => {
    trades.push(buy(m, inUsd, 100, t, `pool-${m}`))
    trades.push(sell(m, outUsd, 100, t + 60, `pool-${m}`))
    pools[`pool-${m}`] = { address: `pool-${m}`, name: '', created: t - age * 3600, base: m, quote: SOL_MINT }
    t += 7200
  }
  const pools = {}
  for (let i = 0; i < 6; i++) add(`N${i}`, 100, i < 3 ? 101 : 20, 2)
  for (let i = 0; i < 6; i++) add(`O${i}`, 100, i < 1 ? 130 : 95, 100)
  const { positions } = buildPositions(toLegs(trades))
  const items = scored(positions, entryContexts(positions, pools, {}, 0), outcomes(positions, {}, T0 + 100 * 86400))
  assert.equal(
    findInsights(items).find((i) => i.id === 'new-pool'),
    undefined,
  )
})

test('rules flag only trades opened after signing, and unknown data is not a breach', () => {
  const { positions } = buildPositions(toLegs([buy('A', 500, 10, T0), buy('B', 50, 10, T0 + 100)]))
  const ctx = entryContexts(positions, {}, {}, 0)
  const rules = [
    { kind: 'maxSize', usd: 100 },
    { kind: 'minPoolAge', hours: 24 },
  ]
  assert.equal(breaksRule(rules[1], positions[0], ctx[positions[0].id]), null)
  assert.deepEqual(
    findBreaches(rules, positions, ctx, T0).map((b) => b.positionId),
    [positions[0].id],
  )
  assert.deepEqual(findBreaches(rules, positions, ctx, T0 + 1), [])
  const msg = rulesMessage('Wallet1', rules, new Date(T0 * 1000))
  assert.match(msg, /^Tokenlens trading rules\nWallet: Wallet1\n1\. No single position bigger than \$100\n2\. /)
  assert.equal(ruleText({ kind: 'noNight', from: 0, to: 6 }), 'No buying between 0:00 and 6:00')
  assert.equal(ruleText({ kind: 'minPoolAge', hours: 1 }), 'No buying from a pool younger than 1 hour')
})

test('the stop-loss rule is broken only by a token still held below the limit', () => {
  const { positions } = buildPositions(
    toLegs([
      buy('A', 100, 100, T0),
      buy('B', 100, 100, T0 + 10),
      buy('C', 100, 100, T0 + 20),
      sell('C', 10, 100, T0 + 30),
    ]),
  )
  const now = T0 + 2 * 86400
  const outs = outcomes(positions, { A: 0.3, B: 0.9 }, now)
  const ctx = entryContexts(positions, {}, {}, 0)
  const rule = { kind: 'stopLoss', pct: 50 }
  const [a, b, c] = ['A', 'B', 'C'].map((m) => positions.find((p) => p.mint === m))
  assert.equal(breaksRule(rule, a, ctx[a.id], outs[a.id]), true)
  assert.equal(breaksRule(rule, b, ctx[b.id], outs[b.id]), false)
  assert.equal(breaksRule(rule, c, ctx[c.id], outs[c.id]), null)
  assert.equal(breaksRule(rule, a, ctx[a.id], outcome(a, undefined, now)), null)
  assert.deepEqual(
    findBreaches([rule], positions, ctx, T0, outs).map((x) => x.positionId),
    [a.id],
  )
  assert.equal(ruleText(rule), 'Sell a token once it is 50% below what I paid')
})

test('pnl summary skips cash tokens and tokens never sold', () => {
  const s = summarizePnl({
    realized: 0,
    unrealized: 0,
    totalTokens: 4,
    tokens: [
      {
        mint: USDC,
        symbol: 'USDC',
        name: '',
        decimals: 6,
        realized: 500,
        unrealized: null,
        avgBuy: 1,
        avgSell: 1,
        buys: 3,
        sells: 3,
        buyUsd: 1,
        sellUsd: 1,
      },
      {
        mint: 'A',
        symbol: 'A',
        name: '',
        decimals: 6,
        realized: 30,
        unrealized: null,
        avgBuy: 1,
        avgSell: 1,
        buys: 1,
        sells: 1,
        buyUsd: 1,
        sellUsd: 1,
      },
      {
        mint: 'B',
        symbol: 'B',
        name: '',
        decimals: 6,
        realized: -80,
        unrealized: null,
        avgBuy: 1,
        avgSell: 1,
        buys: 1,
        sells: 2,
        buyUsd: 1,
        sellUsd: 1,
      },
      {
        mint: 'C',
        symbol: 'C',
        name: '',
        decimals: 6,
        realized: 0,
        unrealized: 12,
        avgBuy: 1,
        avgSell: null,
        buys: 1,
        sells: 0,
        buyUsd: 1,
        sellUsd: 0,
      },
    ],
  })
  assert.equal(s.sold, 2)
  assert.equal(s.winRate, 0.5)
  assert.equal(s.realized, -50)
  assert.equal(s.best.symbol, 'A')
  assert.equal(s.worst.symbol, 'B')
  assert.equal(s.unrealized, 12)
})

test('analyze flags bot-like activity', () => {
  const trades = []
  for (let i = 0; i < 60; i++) trades.push(buy(`M${i}`, 10, 10, T0 + i))
  const a = analyze({ trades, pools: {}, candles: {}, prices: {}, tags: {}, tzOffsetMin: 0, now: T0 + 100 })
  assert.equal(a.botLike, true)
  assert.equal(a.open, 60)
  assert.equal(a.unpriced, 60)
  assert.equal(a.winRate, null)
})

test('open positions are marked to the current price and count only after a day', () => {
  const { positions } = buildPositions(toLegs([buy('A', 100, 100, T0), sell('A', 80, 50, T0 + 60)]))
  const p = positions[0]
  const fresh = outcome(p, 0.1, T0 + 3600)
  assert.equal(fresh.settled, false)
  assert.ok(Math.abs(fresh.pnlUsd - (80 + 5 - 100)) < 1e-9)
  const old = outcome(p, 3, T0 + 2 * 86400)
  assert.equal(old.settled, true)
  assert.ok(Math.abs(old.pnlUsd - (80 + 150 - 100)) < 1e-9)
  assert.equal(old.holdSec, 2 * 86400)
  const unknown = outcome(p, undefined, T0 + 2 * 86400)
  assert.equal(unknown.pnlUsd, null)
  assert.equal(unknown.settled, false)
})

test('a partly sold winner with a remaining bag counts as a win, not as open and ignored', () => {
  const trades = [
    buy('A', 100, 100, T0),
    sell('A', 60, 50, T0 + 60),
    buy('B', 100, 100, T0 + 100),
    sell('B', 30, 100, T0 + 200),
  ]
  const a = analyze({
    trades,
    pools: {},
    candles: {},
    prices: { A: 1.5 },
    tags: {},
    tzOffsetMin: 0,
    now: T0 + 3 * 86400,
  })
  assert.equal(a.settled, 2)
  assert.equal(a.wins, 1)
  assert.equal(a.winRate, 0.5)
  assert.ok(Math.abs(a.pnl - (35 - 70)) < 1e-9)
})
