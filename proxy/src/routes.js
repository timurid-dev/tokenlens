import { compactTokenTrades, shapeCandles, shapePnl, shapePools, shapeWalletTrades } from './shape.js'

const ADDR = '[1-9A-HJ-NP-Za-km-z]{32,44}'
const DAY = 86400
const EARLIEST = 1577836800
export const STEP = 600
const CURSOR = /^[A-Za-z0-9_\-=.+/]{1,2000}$/
const ONE_ADDR = new RegExp(`^${ADDR}$`)
const PRICES = /^\/prices\/([1-9A-HJ-NP-Za-km-z,]{32,1349})$/
const MAX_PRICES = 30

const SIMPLE = [
  { re: new RegExp(`^/token/(${ADDR})/info$`), up: (m) => `/onchain/networks/solana/tokens/${m[1]}/info`, ttl: 300 },
  {
    re: new RegExp(`^/token/(${ADDR})/pools$`),
    up: (m) => `/onchain/networks/solana/tokens/${m[1]}/pools?page=1`,
    ttl: 60,
  },
  {
    re: new RegExp(`^/token/(${ADDR})/holders$`),
    up: (m) => `/onchain/networks/solana/tokens/${m[1]}/top_holders?holders=20`,
    ttl: 300,
  },
  {
    re: new RegExp(`^/token/(${ADDR})/trades$`),
    up: (m) => `/onchain/networks/solana/tokens/${m[1]}/trades?trade_volume_in_usd_greater_than=0`,
    ttl: 60,
    shape: compactTokenTrades,
  },
  { re: /^\/trending$/, up: () => `/onchain/networks/solana/trending_pools?duration=1h`, ttl: 120 },
  {
    re: /^\/search\/([A-Za-z0-9 ._-]{1,40})$/,
    up: (m) => `/onchain/search/pools?network=solana&query=${encodeURIComponent(m[1])}`,
    ttl: 120,
  },
  {
    re: new RegExp(`^/wallet/(${ADDR})/pnl$`),
    up: (m) => `/onchain/wallets/${m[1]}/pnl?networks=solana&per_page=300&sort=total_buy_usd_desc`,
    ttl: 600,
    shape: shapePnl,
  },
  {
    re: new RegExp(`^/pools/((?:${ADDR},){0,29}${ADDR})$`),
    up: (m) => `/onchain/networks/solana/pools/multi/${m[1]}`,
    ttl: 3600,
    shape: shapePools,
  },
]

const WALLET_TRADES = new RegExp(`^/wallet/(${ADDR})/trades/(\\d{10})/(\\d{10})$`)
const CANDLES = new RegExp(`^/pool/(${ADDR})/token/(${ADDR})/before/(\\d{10})$`)

const bad = (error) => ({ status: 400, error })

export function resolve(path, params, now) {
  for (const r of SIMPLE) {
    const m = path.match(r.re)
    if (m) return { upstream: r.up(m), ttl: r.ttl, shape: r.shape, key: path }
  }

  let m = path.match(PRICES)
  if (m) {
    const mints = m[1].split(',')
    if (mints.length > MAX_PRICES || !mints.every((a) => ONE_ADDR.test(a))) return bad('bad token list')
    return {
      upstream: `/onchain/simple/networks/solana/token_price/${mints.join(',')}?include_24hr_price_change=true`,
      ttl: 30,
      key: path,
    }
  }

  m = path.match(WALLET_TRADES)
  if (m) {
    const from = Number(m[2])
    const asked = Number(m[3])
    if (from < EARLIEST || asked > now + DAY || from >= asked) return bad('bad time range')
    if (asked - from > 30 * DAY) return bad('window longer than 30 days')
    const to = Math.min(asked, Math.floor((now - 60) / STEP) * STEP)
    if (from >= to) return bad('bad time range')
    const cursor = params.get('cursor')
    if (cursor !== null && !CURSOR.test(cursor)) return bad('bad cursor')
    const q = cursor ? `per_page=300&cursor=${encodeURIComponent(cursor)}` : `per_page=300&from=${from}&to=${to}`
    return {
      upstream: `/onchain/networks/solana/wallets/${m[1]}/trades?${q}`,
      ttl: to < now - 3600 ? DAY : 300,
      shape: shapeWalletTrades,
      key: cursor ? `${path}?cursor=${encodeURIComponent(cursor)}` : path,
    }
  }

  m = path.match(CANDLES)
  if (m) {
    const before = Number(m[3])
    if (before < EARLIEST || before > now + 3600) return bad('bad timestamp')
    return {
      upstream: `/onchain/networks/solana/pools/${m[1]}/ohlcv/hour?aggregate=1&before_timestamp=${before}&limit=25&currency=usd&token=${m[2]}`,
      ttl: before < now - 3600 ? 7 * DAY : 300,
      shape: shapeCandles,
      key: path,
    }
  }

  return { status: 404, error: 'unknown route' }
}
