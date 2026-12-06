const num = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

const unix = (iso) => {
  if (!iso) return null
  const ms = Date.parse(iso)
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null
}

const mintOf = (id) => (typeof id === 'string' && id.startsWith('solana_') ? id.slice(7) : null)

export function compactTokenTrades(body) {
  const rows = (body.data || []).slice(0, 100).map((d) => d.attributes)
  return {
    trades: rows
      .filter((a) => !a.is_anomalous)
      .map((a) => ({
        t: a.block_timestamp,
        kind: a.kind,
        usd: Number(a.volume_in_usd),
        wallet: a.tx_from_address,
        tx: a.tx_hash,
      })),
  }
}

export function shapeWalletTrades(body) {
  const trades = []
  for (const d of body.data || []) {
    const a = d.attributes || {}
    if (a.is_anomalous) continue
    const t = unix(a.block_timestamp)
    if (t === null || (a.kind !== 'buy' && a.kind !== 'sell')) continue
    trades.push({
      t,
      kind: a.kind,
      pool: a.pool_address,
      dex: a.pool_dex ?? null,
      inMint: a.from_token_address,
      outMint: a.to_token_address,
      inAmount: num(a.from_token_amount),
      outAmount: num(a.to_token_amount),
      inPrice: num(a.price_from_in_usd),
      outPrice: num(a.price_to_in_usd),
      usd: num(a.volume_in_usd),
      tx: a.tx_hash,
    })
  }
  return { next: body.meta?.next_cursor ?? null, trades }
}

export function shapePnl(body) {
  const a = body.data?.attributes || {}
  return {
    realized: num(a.total_realized_pnl_usd),
    unrealized: num(a.total_unrealized_pnl_usd),
    totalTokens: a.total_tokens ?? 0,
    tokens: (a.token_stats || [])
      .filter((s) => s.network === 'solana')
      .map((s) => ({
        mint: s.address,
        symbol: s.symbol ?? '',
        name: s.name ?? '',
        decimals: s.decimals ?? null,
        realized: num(s.realized_pnl_usd),
        unrealized: num(s.unrealized_pnl_usd),
        avgBuy: num(s.average_buy_price_usd),
        avgSell: num(s.average_sell_price_usd),
        buys: s.total_buy_count ?? 0,
        sells: s.total_sell_count ?? 0,
        buyUsd: num(s.total_buy_usd),
        sellUsd: num(s.total_sell_usd),
      })),
  }
}

export function shapePools(body) {
  return {
    pools: (body.data || []).map((d) => {
      const a = d.attributes || {}
      const r = d.relationships || {}
      return {
        address: a.address,
        name: a.name ?? '',
        dex: r.dex?.data?.id ?? null,
        created: unix(a.pool_created_at),
        base: mintOf(r.base_token?.data?.id),
        quote: mintOf(r.quote_token?.data?.id),
        reserveUsd: num(a.reserve_in_usd),
      }
    }),
  }
}

export function shapeCandles(body) {
  const list = body.data?.attributes?.ohlcv_list || []
  return {
    candles: list
      .filter((c) => Array.isArray(c) && c.length >= 6)
      .map((c) => c.slice(0, 6).map(Number))
      .filter((c) => c.every(Number.isFinite))
      .sort((x, y) => x[0] - y[0]),
  }
}
