import { COOLDOWN_MIN, type EntryContext } from './entry.ts'
import { money } from './format.ts'
import type { Outcome } from './outcome.ts'
import type { Position } from './positions.ts'

export type Rule =
  | { kind: 'maxRunUp'; pct: number }
  | { kind: 'minPoolAge'; hours: number }
  | { kind: 'cooldown' }
  | { kind: 'noNight'; from: number; to: number }
  | { kind: 'maxSize'; usd: number }
  | { kind: 'stopLoss'; pct: number }

export function ruleText(r: Rule): string {
  switch (r.kind) {
    case 'maxRunUp':
      return `No buying a token that is already up ${r.pct}% or more in the last 24 hours`
    case 'minPoolAge':
      return `No buying from a pool younger than ${r.hours === 1 ? '1 hour' : `${r.hours} hours`}`
    case 'cooldown':
      return `Wait ${COOLDOWN_MIN} minutes after closing a loss before the next buy`
    case 'noNight':
      return `No buying between ${r.from}:00 and ${r.to}:00`
    case 'maxSize':
      return `No single position bigger than ${money(r.usd)}`
    case 'stopLoss':
      return `Sell a token once it is ${r.pct}% below what I paid`
  }
}

export function breaksRule(r: Rule, p: Position, c: EntryContext | undefined, o?: Outcome): boolean | null {
  if (r.kind === 'stopLoss') {
    if (p.status !== 'open' || !o || o.returnPct === null) return null
    return o.returnPct <= -r.pct
  }
  if (!c) return null
  switch (r.kind) {
    case 'maxRunUp':
      return c.runUpPct === null ? null : c.runUpPct >= r.pct
    case 'minPoolAge':
      return c.poolAgeH === null ? null : c.poolAgeH < r.hours
    case 'cooldown':
      return c.afterLoss
    case 'noNight':
      return c.hour >= r.from && c.hour < r.to
    case 'maxSize':
      return p.buyUsd > r.usd
  }
}

export interface Breach {
  positionId: string
  rule: Rule
}

export function findBreaches(
  rules: Rule[],
  positions: Position[],
  ctx: Record<string, EntryContext>,
  since: number,
  outs: Record<string, Outcome> = {},
): Breach[] {
  const out: Breach[] = []
  for (const p of positions) {
    if (p.openT < since) continue
    for (const r of rules) {
      if (breaksRule(r, p, ctx[p.id], outs[p.id]) === true) out.push({ positionId: p.id, rule: r })
    }
  }
  return out
}

export function rulesMessage(wallet: string, rules: Rule[], signedAt: Date): string {
  return [
    'Tokenlens trading rules',
    `Wallet: ${wallet}`,
    ...rules.map((r, i) => `${i + 1}. ${ruleText(r)}`),
    `Signed: ${signedAt.toISOString()}`,
  ].join('\n')
}
