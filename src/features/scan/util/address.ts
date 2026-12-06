const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
const BASE58_RUN = /[1-9A-HJ-NP-Za-km-z]+/g

export type AddressKind = 'token' | 'wallet'

export function isAddress(value: string): boolean {
  return ADDRESS.test(value)
}

function queryParam(query: string, name: string): string | null {
  for (const part of query.split('&')) {
    const [key, value = ''] = part.split('=')
    if (key !== name) continue
    try {
      return decodeURIComponent(value)
    } catch {
      return null
    }
  }
  return null
}

export function extractAddress(text: string, kind: AddressKind): string | null {
  const trimmed = text.trim()
  if (isAddress(trimmed)) return trimmed
  const uri = trimmed.match(/^solana:([^?]*)(?:\?(.*))?$/)
  if (uri) {
    const token = kind === 'token' ? queryParam(uri[2] ?? '', 'spl-token') : null
    const pick = token ?? uri[1]
    return isAddress(pick) ? pick : null
  }
  return (trimmed.match(BASE58_RUN) ?? []).find(isAddress) ?? null
}

const NOT_BASE58 = /[^1-9A-HJ-NP-Za-km-z]/
const NOT_BASE58_ALL = /[^1-9A-HJ-NP-Za-km-z]/g
export const ADDRESS_MAX = 44

export function maskAddressInput(prev: string, next: string, kind: AddressKind): string | null {
  const inserted = next.startsWith(prev) ? next.slice(prev.length) : next
  const found = extractAddress(next, kind) ?? extractAddress(inserted, kind)
  if (found) return found
  if (inserted.length > 1 && NOT_BASE58.test(inserted.trim())) return null
  return next.replace(NOT_BASE58_ALL, '').slice(0, ADDRESS_MAX)
}
