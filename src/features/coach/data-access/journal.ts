import { useStore } from '@nanostores/react'
import { atom, computed } from 'nanostores'
import { useMemo } from 'react'
import { createMMKV } from 'react-native-mmkv'

import type { Rule } from '@/features/coach/util/rules'

export const TAGS = ['Plan', 'FOMO', 'Tip', 'Revenge', 'Bored', 'News'] as const

export interface JournalEntry {
  note: string
  tags: string[]
  updatedAt: number
}

export interface SignedRules {
  wallet: string
  rules: Rule[]
  message: string
  signature: string
  signer: string
  signedAt: number
  verified: boolean
}

export interface RecentWallet {
  wallet: string
  label: string | null
  openedAt: number
}

interface CoachState {
  journal: Record<string, JournalEntry>
  drafts: Rule[]
  signed: Record<string, SignedRules>
  recent: RecentWallet[]
  seen: Record<string, number>
}

const KEY = 'tokenlens:coach-state'
const storage = createMMKV({ id: 'tokenlens-journal' })
const EMPTY: CoachState = { journal: {}, drafts: [], signed: {}, recent: [], seen: {} }

function load(): CoachState {
  try {
    const raw = storage.getString(KEY)
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<CoachState>) } : EMPTY
  } catch {
    return EMPTY
  }
}

export const $coach = atom<CoachState>(load())
$coach.listen((s) => storage.set(KEY, JSON.stringify(s)))

const entryKey = (wallet: string, id: string) => `${wallet}|${id}`

function update(fn: (s: CoachState) => CoachState) {
  $coach.set(fn($coach.get()))
}

function patchEntry(wallet: string, id: string, fn: (e: JournalEntry) => JournalEntry) {
  update((s) => {
    const k = entryKey(wallet, id)
    const next = fn(s.journal[k] ?? { note: '', tags: [], updatedAt: 0 })
    const journal = { ...s.journal }
    if (!next.note.trim() && next.tags.length === 0) delete journal[k]
    else journal[k] = { ...next, updatedAt: Date.now() }
    return { ...s, journal }
  })
}

export function setNote(wallet: string, id: string, note: string) {
  patchEntry(wallet, id, (e) => ({ ...e, note }))
}

export function toggleTag(wallet: string, id: string, tag: string) {
  patchEntry(wallet, id, (e) => ({
    ...e,
    tags: e.tags.includes(tag) ? e.tags.filter((t) => t !== tag) : [...e.tags, tag],
  }))
}

export function addDraftRule(rule: Rule) {
  update((s) => ({ ...s, drafts: [...s.drafts.filter((r) => r.kind !== rule.kind), rule] }))
}

export function removeDraftRule(kind: Rule['kind']) {
  update((s) => ({ ...s, drafts: s.drafts.filter((r) => r.kind !== kind) }))
}

export function saveSignedRules(signed: SignedRules) {
  update((s) => ({ ...s, signed: { ...s.signed, [signed.wallet]: signed } }))
}

export function clearSignedRules(wallet: string) {
  update((s) => {
    const signed = { ...s.signed }
    delete signed[wallet]
    return { ...s, signed }
  })
}

export function rememberWallet(wallet: string, label: string | null) {
  update((s) => ({
    ...s,
    recent: [{ wallet, label, openedAt: Date.now() }, ...s.recent.filter((r) => r.wallet !== wallet)].slice(0, 10),
  }))
}

export function forgetWallet(wallet: string) {
  update((s) => ({ ...s, recent: s.recent.filter((r) => r.wallet !== wallet) }))
}

export function markSeen(wallet: string, lastTradeT: number) {
  if (($coach.get().seen[wallet] ?? 0) >= lastTradeT) return
  update((s) => ({ ...s, seen: { ...s.seen, [wallet]: lastTradeT } }))
}

const $journal = computed($coach, (s) => s.journal)

export function useJournalEntry(wallet: string, id: string): JournalEntry | null {
  const journal = useStore($journal)
  return journal[entryKey(wallet, id)] ?? null
}

export function useJournal(wallet: string): { tags: Record<string, string[]>; notes: Record<string, string> } {
  const journal = useStore($journal)
  return useMemo(() => {
    const tags: Record<string, string[]> = {}
    const notes: Record<string, string> = {}
    const prefix = `${wallet}|`
    for (const [k, e] of Object.entries(journal)) {
      if (!k.startsWith(prefix)) continue
      const id = k.slice(prefix.length)
      if (e.tags.length) tags[id] = e.tags
      if (e.note.trim()) notes[id] = e.note
    }
    return { tags, notes }
  }, [journal, wallet])
}

export function useCoachState() {
  return useStore($coach)
}
