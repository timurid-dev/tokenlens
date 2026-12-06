import { COOLDOWN_MIN, type EntryContext } from './entry.ts'
import { money, pct, signedMoney, signedPct } from './format.ts'
import type { Outcome } from './outcome.ts'
import type { Position } from './positions.ts'
import type { Rule } from './rules.ts'
import { rankTest } from './stats.ts'

export interface Scored {
  p: Position
  c: EntryContext
  o: Outcome & { pnlUsd: number }
}

export interface Group {
  n: number
  wins: number
  winRate: number
  pnl: number
  medianReturn: number
}

export interface Insight {
  id: string
  title: string
  detail: string
  tone: 'bad' | 'good'
  smallSample: boolean
  group: Group
  rest: Group
  rule: Rule | null
  effect: number
}

export const MIN_GROUP = 5
export const MAX_P = 0.05
export const MIN_EFFECT = 0.15
export const HELD_LOSS_SHARE = 0.2
export const STOP_LOSS_PCT = 50
const SMALL = 10

interface Lens {
  id: string
  family: string
  title: string
  test: (s: Scored) => boolean | null
  rule: Rule | null
}

export function scored(
  positions: Position[],
  ctx: Record<string, EntryContext>,
  outs: Record<string, Outcome>,
): Scored[] {
  const list: Scored[] = []
  for (const p of positions) {
    const c = ctx[p.id]
    const o = outs[p.id]
    if (!c || !o || !o.settled || o.pnlUsd === null) continue
    list.push({ p, c, o: { ...o, pnlUsd: o.pnlUsd } })
  }
  return list
}

export function group(items: Scored[]): Group {
  const wins = items.filter((s) => s.o.pnlUsd > 0).length
  const returns = items.map((s) => s.o.returnPct ?? 0)
  return {
    n: items.length,
    wins,
    winRate: items.length ? wins / items.length : 0,
    pnl: items.reduce((sum, s) => sum + s.o.pnlUsd, 0),
    medianReturn: returns.length ? median(returns) : 0,
  }
}

function quantile(xs: number[], q: number): number {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

export function roundSizeUp(n: number): number {
  if (n >= 1000) return Math.ceil(n / 100) * 100
  if (n >= 100) return Math.ceil(n / 10) * 10
  return Math.max(1, Math.ceil(n))
}

function lenses(items: Scored[], tags: Record<string, string[]>): Lens[] {
  const out: Lens[] = [
    {
      id: 'run-up',
      family: 'run-up',
      title: 'Buying after the price already doubled',
      test: (s) => (s.c.runUpPct === null ? null : s.c.runUpPct >= 100),
      rule: { kind: 'maxRunUp', pct: 100 },
    },
    {
      id: 'new-pool',
      family: 'pool-age',
      title: 'Buying pools less than a day old',
      test: (s) => (s.c.poolAgeH === null ? null : s.c.poolAgeH < 24),
      rule: { kind: 'minPoolAge', hours: 24 },
    },
    {
      id: 'launch-hour',
      family: 'pool-age',
      title: 'Buying pools less than an hour old',
      test: (s) => (s.c.poolAgeH === null ? null : s.c.poolAgeH < 1),
      rule: { kind: 'minPoolAge', hours: 1 },
    },
    {
      id: 'after-loss',
      family: 'after-loss',
      title: `Buying again within ${COOLDOWN_MIN} minutes of a loss`,
      test: (s) => s.c.afterLoss,
      rule: { kind: 'cooldown' },
    },
    {
      id: 'night',
      family: 'night',
      title: 'Buying between midnight and 6 am',
      test: (s) => s.c.hour < 6,
      rule: { kind: 'noNight', from: 0, to: 6 },
    },
    {
      id: 'quick-flip',
      family: 'quick-flip',
      title: 'Selling within 10 minutes of buying',
      test: (s) => (s.p.status === 'closed' ? s.o.holdSec < 600 : false),
      rule: null,
    },
  ]
  if (items.length >= MIN_GROUP * 4) {
    const cut = roundSizeUp(
      quantile(
        items.map((s) => s.p.buyUsd),
        0.75,
      ),
    )
    out.push({
      id: 'big-size',
      family: 'big-size',
      title: `Your biggest bets (over ${money(cut)})`,
      test: (s) => s.p.buyUsd > cut,
      rule: { kind: 'maxSize', usd: cut },
    })
  }
  const tagCount = new Map<string, number>()
  for (const s of items) for (const t of tags[s.p.id] ?? []) tagCount.set(t, (tagCount.get(t) ?? 0) + 1)
  for (const [tag, n] of tagCount) {
    if (n < MIN_GROUP) continue
    out.push({
      id: `tag:${tag}`,
      family: `tag:${tag}`,
      title: `Trades you tagged "${tag}"`,
      test: (s) => (tags[s.p.id] ?? []).includes(tag),
      rule: null,
    })
  }
  return out
}

function split(items: Scored[], test: (s: Scored) => boolean | null): { inside: Scored[]; outside: Scored[] } {
  const inside: Scored[] = []
  const outside: Scored[] = []
  for (const s of items) {
    const r = test(s)
    if (r === true) inside.push(s)
    else if (r === false) outside.push(s)
  }
  return { inside, outside }
}

const returns = (items: Scored[]) => items.map((s) => s.o.returnPct ?? 0)

export function heldLosers(items: Scored[]): Insight | null {
  const kept = items.filter((s) => s.p.status === 'open' && s.o.pnlUsd < 0)
  if (kept.length < MIN_GROUP) return null
  const lost = items.reduce((sum, s) => sum + Math.min(0, s.o.pnlUsd), 0)
  const g = group(kept)
  if (!(lost < 0) || g.pnl / lost < HELD_LOSS_SHARE) return null
  const sold = items.filter((s) => s.p.status === 'closed' && s.o.pnlUsd < 0)
  const rest = group(sold)
  return {
    id: 'held-losers',
    title: 'Keeping tokens that are down instead of selling',
    detail:
      `You still hold ${g.n} tokens bought more than a day ago that are now down a median ${pct(Math.abs(g.medianReturn))}. ` +
      `Together they are ${signedMoney(g.pnl)}, ${pct((g.pnl / lost) * 100)} of what you lost on these trades.` +
      (rest.n >= MIN_GROUP ? ` Losing trades you did sell ended at a median ${signedPct(rest.medianReturn)}.` : ''),
    tone: 'bad',
    smallSample: g.n < SMALL,
    group: g,
    rest,
    rule: { kind: 'stopLoss', pct: STOP_LOSS_PCT },
    effect: 0,
  }
}

export function findInsights(items: Scored[], tags: Record<string, string[]> = {}): Insight[] {
  const best = new Map<string, { insight: Insight; p: number }>()
  for (const lens of lenses(items, tags)) {
    const { inside, outside } = split(items, lens.test)
    if (inside.length < MIN_GROUP || outside.length < MIN_GROUP) continue
    const t = rankTest(returns(inside), returns(outside))
    if (t.p >= MAX_P || Math.abs(t.superiority - 0.5) < MIN_EFFECT) continue
    const g = group(inside)
    const rest = group(outside)
    const tone = t.superiority < 0.5 ? 'bad' : 'good'
    if (tone === 'bad' ? g.medianReturn >= rest.medianReturn : g.medianReturn <= rest.medianReturn) continue
    const prev = best.get(lens.family)
    if (prev && prev.p <= t.p) continue
    best.set(lens.family, {
      p: t.p,
      insight: {
        id: lens.id,
        title: lens.title,
        detail:
          `Median result ${signedPct(g.medianReturn)} vs ${signedPct(rest.medianReturn)} on your other trades. ` +
          `${g.wins} of ${g.n} made money (${pct(g.winRate * 100)} vs ${pct(rest.winRate * 100)}).` +
          (tone === 'bad' ? ` Total on these: ${signedMoney(g.pnl)}.` : ''),
        tone,
        smallSample: g.n < SMALL,
        group: g,
        rest,
        rule: tone === 'bad' ? lens.rule : null,
        effect: t.superiority,
      },
    })
  }
  const found = [...best.values()].map((b) => b.insight)
  const held = heldLosers(items)
  if (held) found.push(held)
  return found.sort((a, b) => {
    if (a.tone !== b.tone) return a.tone === 'bad' ? -1 : 1
    if (a.tone === 'bad') return a.group.pnl - b.group.pnl
    return b.effect - a.effect
  })
}

export function compareBy(items: Scored[], id: string): { inside: Group; rest: Group } | null {
  const lens = lenses(items, {}).find((l) => l.id === id)
  if (!lens) return null
  const { inside, outside } = split(items, lens.test)
  return { inside: group(inside), rest: group(outside) }
}

export function costliestHabit(insights: Insight[]): Insight | null {
  return insights.find((i) => i.tone === 'bad' && i.group.pnl < 0) ?? null
}
