export function money(n: number): string {
  const a = Math.abs(n)
  let s: string
  if (a >= 1e6) s = `$${(a / 1e6).toFixed(1)}M`
  else if (a >= 1e4) s = `$${(a / 1e3).toFixed(0)}K`
  else if (a >= 1e3) s = `$${(a / 1e3).toFixed(1)}K`
  else if (a >= 10) s = `$${a.toFixed(0)}`
  else s = `$${a.toFixed(2)}`
  return n < 0 ? `-${s}` : s
}

export function signedMoney(n: number): string {
  return n > 0 ? `+${money(n)}` : money(n)
}

export function pct(n: number): string {
  return `${Math.round(n)}%`
}

export function signedPct(n: number): string {
  const r = Math.round(n)
  return r > 0 ? `+${r}%` : `${r}%`
}

export function duration(sec: number): string {
  if (sec < 60) return `${Math.max(1, Math.round(sec))}s`
  if (sec < 3600) return `${Math.round(sec / 60)} min`
  if (sec < 48 * 3600) return `${(sec / 3600).toFixed(sec < 10 * 3600 ? 1 : 0)} h`
  return `${Math.round(sec / 86400)} days`
}

export function shortAddress(a: string): string {
  return a.length > 10 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a
}
