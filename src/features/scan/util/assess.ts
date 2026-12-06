export type Level = 'ok' | 'warn' | 'risk' | 'unknown'

export interface Check {
  id: string
  level: Level
  title: string
  detail: string
}

export interface TokenInfoInput {
  mint_authority?: string | null
  freeze_authority?: string | null
  is_honeypot?: string | null
  gt_score?: number | null
  holders?: { count?: number | null; distribution_percentage?: { top_10?: string | null } | null } | null
}

export interface PoolInput {
  name: string
  dex?: string | null
  reserveUsd: number
  createdAt: string | null
  volume24hUsd: number
  priceChange24h: number | null
  h1: { buys: number; sells: number; buyers: number; sellers: number }
}

export interface ExitQuote {
  routeFound: boolean
  priceImpactPct: number | null
  sellUsd: number
}

export interface AssessInput {
  info: TokenInfoInput | null
  pools: PoolInput[]
  exit: ExitQuote | null
  now: Date
}

export interface Verdict {
  level: 'risk' | 'warn' | 'ok'
  label: string
  checks: Check[]
}

export function usd(n: number): string {
  if (!Number.isFinite(n)) return '?'
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`
  return `$${n.toFixed(0)}`
}

export function age(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`
  if (hours < 48) return `${Math.round(hours)} hours`
  return `${Math.round(hours / 24)} days`
}

function flag(v: string | null | undefined): 'yes' | 'no' | null {
  if (v === 'yes' || v === 'no') return v
  return null
}

export function checkAuthorities(info: TokenInfoInput | null): Check[] {
  const mint = flag(info?.mint_authority)
  const freeze = flag(info?.freeze_authority)
  return [
    mint === null
      ? { id: 'mint', level: 'unknown', title: 'Supply', detail: 'Mint authority status is not available.' }
      : mint === 'yes'
        ? {
            id: 'mint',
            level: 'risk',
            title: 'Supply is not fixed',
            detail: 'The mint authority is still active, so the issuer can create more tokens and dilute holders.',
          }
        : {
            id: 'mint',
            level: 'ok',
            title: 'Supply is fixed',
            detail: 'The mint authority is revoked. Nobody can create more tokens.',
          },
    freeze === null
      ? { id: 'freeze', level: 'unknown', title: 'Freeze', detail: 'Freeze authority status is not available.' }
      : freeze === 'yes'
        ? {
            id: 'freeze',
            level: 'risk',
            title: 'Issuer can freeze tokens',
            detail:
              'The freeze authority is active. The issuer can lock the tokens in your wallet so you cannot sell or move them.',
          }
        : {
            id: 'freeze',
            level: 'ok',
            title: 'No freeze authority',
            detail: 'The issuer cannot freeze tokens in your wallet.',
          },
  ]
}

export function checkHoneypot(info: TokenInfoInput | null): Check | null {
  if (flag(info?.is_honeypot) !== 'yes') return null
  return {
    id: 'honeypot',
    level: 'risk',
    title: 'Flagged as a honeypot',
    detail: 'CoinGecko flags this token as a honeypot: buyers may be unable to sell.',
  }
}

export function checkLiquidity(pools: PoolInput[]): Check {
  if (pools.length === 0) {
    return {
      id: 'liquidity',
      level: 'risk',
      title: 'No trading pools',
      detail: 'CoinGecko lists no DEX pool for this token, so there is no market to sell into.',
    }
  }
  const total = pools.reduce((s, p) => s + (Number.isFinite(p.reserveUsd) ? p.reserveUsd : 0), 0)
  const detail = `${usd(total)} of liquidity across ${pools.length} pool${pools.length === 1 ? '' : 's'}.`
  if (total < 10_000) {
    return {
      id: 'liquidity',
      level: 'risk',
      title: 'Very thin liquidity',
      detail: `${detail} Even small sells will move the price a lot.`,
    }
  }
  if (total < 100_000) {
    return {
      id: 'liquidity',
      level: 'warn',
      title: 'Thin liquidity',
      detail: `${detail} Large trades will move the price.`,
    }
  }
  return { id: 'liquidity', level: 'ok', title: 'Liquidity', detail }
}

export function checkAge(pools: PoolInput[], now: Date): Check {
  const times = pools.map((p) => (p.createdAt ? Date.parse(p.createdAt) : NaN)).filter((t) => Number.isFinite(t))
  if (times.length === 0)
    return { id: 'age', level: 'unknown', title: 'Pool age', detail: 'Pool creation time is not available.' }
  const hours = (now.getTime() - Math.min(...times)) / 3_600_000
  const detail = `The oldest pool was created ${age(hours)} ago.`
  if (hours < 24)
    return {
      id: 'age',
      level: 'risk',
      title: 'Brand-new market',
      detail: `${detail} A new pool has little trading history to judge it by.`,
    }
  if (hours < 24 * 7) return { id: 'age', level: 'warn', title: 'Young market', detail }
  return { id: 'age', level: 'ok', title: 'Market age', detail }
}

export function checkConcentration(info: TokenInfoInput | null): Check {
  const raw = info?.holders?.distribution_percentage?.top_10
  const top10 = raw == null ? NaN : Number(raw)
  const count = info?.holders?.count
  if (!Number.isFinite(top10))
    return { id: 'holders', level: 'unknown', title: 'Holders', detail: 'Holder distribution is not available.' }
  const who = count ? ` ${count.toLocaleString('en-US')} holders in total.` : ''
  const detail = `The top 10 wallets hold ${top10.toFixed(1)}% of the supply (including pools and exchanges).${who}`
  if (top10 > 50) return { id: 'holders', level: 'risk', title: 'Supply is concentrated', detail }
  if (top10 > 30) return { id: 'holders', level: 'warn', title: 'Large holders', detail }
  return { id: 'holders', level: 'ok', title: 'Holder spread', detail }
}

export function checkFlow(pools: PoolInput[]): Check {
  const top = pools.slice(0, 3)
  const buys = top.reduce((s, p) => s + p.h1.buys, 0)
  const sells = top.reduce((s, p) => s + p.h1.sells, 0)
  const sellers = top.reduce((s, p) => s + p.h1.sellers, 0)
  const buyers = top.reduce((s, p) => s + p.h1.buyers, 0)
  const change = pools[0]?.priceChange24h ?? null
  const volume = pools.reduce((s, p) => s + (Number.isFinite(p.volume24hUsd) ? p.volume24hUsd : 0), 0)
  const parts = [`Last hour: ${buys} buys and ${sells} sells by ${buyers} buyers and ${sellers} sellers.`]
  if (change !== null) parts.push(`Price ${change >= 0 ? '+' : ''}${change.toFixed(1)}% in 24h.`)
  parts.push(`24h volume ${usd(volume)}.`)
  const detail = parts.join(' ')
  if (change !== null && change <= -50) return { id: 'flow', level: 'risk', title: 'Price collapsing', detail }
  if (buys + sells >= 20 && sellers > 2 * Math.max(buyers, 1))
    return { id: 'flow', level: 'warn', title: 'Heavy selling', detail }
  if (change !== null && change <= -25) return { id: 'flow', level: 'warn', title: 'Falling price', detail }
  if (volume < 1_000) return { id: 'flow', level: 'warn', title: 'Almost no trading', detail }
  return { id: 'flow', level: 'ok', title: 'Trading activity', detail }
}

export function checkExit(exit: ExitQuote | null): Check {
  if (!exit)
    return {
      id: 'exit',
      level: 'unknown',
      title: 'Exit check',
      detail: 'Could not check whether the token can be sold.',
    }
  if (!exit.routeFound) {
    return {
      id: 'exit',
      level: 'risk',
      title: 'No way to sell found',
      detail: `Jupiter found no route to sell ${usd(exit.sellUsd)} of this token for SOL.`,
    }
  }
  const impact = exit.priceImpactPct ?? 0
  const shown = impact < 0.1 ? 'less than 0.1' : `about ${impact.toFixed(1)}`
  const detail = `Selling ${usd(exit.sellUsd)} for SOL would move the price by ${shown}% (Jupiter quote).`
  if (impact >= 10) return { id: 'exit', level: 'risk', title: 'Hard to sell', detail }
  if (impact >= 3) return { id: 'exit', level: 'warn', title: 'Costly to sell', detail }
  return { id: 'exit', level: 'ok', title: 'Can be sold', detail }
}

export function checkScore(info: TokenInfoInput | null): Check | null {
  const s = info?.gt_score
  if (s == null || !Number.isFinite(s)) return null
  const detail = `GT Score ${s.toFixed(0)}/100, the GeckoTerminal trust score from the CoinGecko API.`
  if (s < 30) return { id: 'score', level: 'warn', title: 'Low trust score', detail }
  return { id: 'score', level: 'ok', title: 'Trust score', detail }
}

const ORDER: Record<Level, number> = { risk: 0, warn: 1, unknown: 2, ok: 3 }

export function assess(input: AssessInput): Verdict {
  const checks = [
    checkHoneypot(input.info),
    checkExit(input.exit),
    ...checkAuthorities(input.info),
    checkLiquidity(input.pools),
    checkConcentration(input.info),
    checkAge(input.pools, input.now),
    checkFlow(input.pools),
    checkScore(input.info),
  ].filter((c): c is Check => c !== null)
  checks.sort((a, b) => ORDER[a.level] - ORDER[b.level])
  const risks = checks.filter((c) => c.level === 'risk').length
  const warns = checks.filter((c) => c.level === 'warn').length
  if (risks > 0) return { level: 'risk', label: `${risks} red flag${risks === 1 ? '' : 's'}`, checks }
  if (warns > 0) return { level: 'warn', label: `${warns} thing${warns === 1 ? '' : 's'} to watch`, checks }
  return { level: 'ok', label: 'No red flags found', checks }
}
