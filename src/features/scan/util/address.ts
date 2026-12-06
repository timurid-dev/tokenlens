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
