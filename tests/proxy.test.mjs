import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { assetLinks } from '../proxy/src/identity.js'
import { resolve, STEP } from '../proxy/src/routes.js'
import { shapeCandles, shapePnl, shapePools, shapeWalletTrades } from '../proxy/src/shape.js'

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))
const W = 'Ae9Jupqbu8WFWd6VZVS5EXJ7RZubZddd4QfERSbwzF6M'
const P = '6nD6d8gG17wakW6Wu5URktBZQp3uxp5orgPa576QXigJ'
const now = 1796510000
const none = new URLSearchParams()

test('wallet trades route checks the window and clamps the end to a stable past step', () => {
  const r = resolve(`/wallet/${W}/trades/${now - 10 * 86400}/${now + 300}`, none, now)
  assert.equal(r.status, undefined)
  const step = Math.floor((now - 60) / STEP) * STEP
  assert.match(r.upstream, new RegExp(`to=${step}$`))
  assert.equal(resolve(`/wallet/${W}/trades/${now - 10 * 86400}/${now + 300}`, none, now + 200).upstream, r.upstream)
  assert.equal(r.ttl, 300)
  assert.equal(resolve(`/wallet/${W}/trades/${now - 31 * 86400}/${now}`, none, now).status, 400)
  assert.equal(resolve(`/wallet/${W}/trades/${now}/${now - 10}`, none, now).status, 400)
  assert.equal(resolve(`/wallet/${W}/trades/${now - 30}/${now + 10}`, none, now).status, 400)
  assert.equal(resolve(`/wallet/${W}/trades/1000000000/1000086400`, none, now).status, 400)
})

test('closed trade windows are cached for a day and carry the cursor', () => {
  const r = resolve(
    `/wallet/${W}/trades/${now - 40 * 86400}/${now - 20 * 86400}`,
    new URLSearchParams({ cursor: 'eyJh.b-c_d=' }),
    now,
  )
  assert.equal(r.ttl, 86400)
  assert.match(r.upstream, /\?per_page=300&cursor=eyJh\.b-c_d%3D$/)
  assert.match(r.key, /\?cursor=/)
  assert.equal(
    resolve(`/wallet/${W}/trades/${now - 86400}/${now}`, new URLSearchParams({ cursor: 'a b' }), now).status,
    400,
  )
})

test('other routes accept only addresses and known shapes', () => {
  assert.equal(resolve(`/wallet/${W}/pnl`, none, now).ttl, 600)
  assert.equal(resolve(`/pools/${P},${W}`, none, now).ttl, 3600)
  assert.equal(resolve(`/pool/${P}/token/${W}/before/${now - 7200}`, none, now).ttl, 7 * 86400)
  assert.equal(resolve(`/pool/${P}/token/${W}/before/${now + 2 * 86400}`, none, now).status, 400)
  assert.equal(resolve(`/wallet/0x4b3f1048c55faa0c0873e249e541139360501f2a/pnl`, none, now).status, 404)
  assert.equal(resolve(`/wallet/${W}/pnl/../../key`, none, now).status, 404)
})

test('wallet trades are reduced to numbers and anomalous rows are dropped', () => {
  const raw = fixture('raw-wallet-trades.json')
  raw.data[1].attributes.is_anomalous = true
  const out = shapeWalletTrades(raw)
  assert.equal(out.trades.length, raw.data.length - 1)
  const first = out.trades[0]
  assert.equal(typeof first.t, 'number')
  assert.equal(typeof first.usd, 'number')
  assert.ok(first.inMint && first.outMint && first.tx)
  assert.equal(out.next, null)
})

test('pnl keeps per-token totals', () => {
  const out = shapePnl(fixture('raw-pnl.json'))
  assert.ok(out.totalTokens > 0)
  assert.ok(out.tokens.length > 0)
  for (const t of out.tokens) {
    assert.ok(t.mint)
    assert.equal(typeof t.buys, 'number')
  }
})

test('pools carry creation time and both token mints', () => {
  const out = shapePools(fixture('raw-pools.json'))
  assert.ok(out.pools.length > 0)
  for (const p of out.pools) {
    assert.equal(typeof p.created, 'number')
    assert.ok(p.base && p.quote)
  }
})

test('candles come back oldest first', () => {
  const out = shapeCandles(fixture('raw-ohlcv.json'))
  assert.ok(out.candles.length > 0)
  for (let i = 1; i < out.candles.length; i++) assert.ok(out.candles[i][0] > out.candles[i - 1][0])
})

test('asset links declare the app package and only well-formed certificate fingerprints', () => {
  const cert = 'fa:c6:17:45:dc:09:03:78:6f:b9:ed:e6:2a:96:2b:39:9f:73:48:f0:bb:6f:89:9b:83:32:66:75:91:03:3b:9c'
  const links = assetLinks({ APP_PACKAGE: 'com.tokenlens.app', APP_CERTS: `${cert}, nope` })
  assert.deepEqual(links, [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: 'com.tokenlens.app',
        sha256_cert_fingerprints: [cert.toUpperCase()],
      },
    },
  ])
  assert.equal(assetLinks({ APP_PACKAGE: 'com.tokenlens.app', APP_CERTS: 'nope' }), null)
  assert.equal(assetLinks({}), null)
})

test('price lists are split on commas and long junk is rejected quickly', () => {
  const now = 1_800_000_000
  const none = new URLSearchParams()
  const A = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
  const B = 'So11111111111111111111111111111111111111112'
  assert.match(resolve(`/prices/${A},${B}`, none, now).upstream, new RegExp(`/token_price/${A},${B}\?`))
  assert.equal(resolve(`/prices/${A},`, none, now).status, 400)
  assert.equal(resolve(`/prices/${A}${B}`, none, now).status, 400)
  assert.equal(resolve(`/prices/${Array(30).fill(A).join(',')}`, none, now).ttl, 30)
  const started = performance.now()
  assert.equal(resolve(`/prices/${'A'.repeat(1300)}!`, none, now).status, 404)
  assert.ok(performance.now() - started < 50)
})
