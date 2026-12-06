export interface RankTest {
  superiority: number
  p: number
}

function erf(x: number): number {
  const sign = Math.sign(x)
  const a = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * a)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a)
  return sign * y
}

export function normalCdf(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

export function rankTest(a: number[], b: number[]): RankTest {
  const n1 = a.length
  const n2 = b.length
  if (n1 === 0 || n2 === 0) return { superiority: 0.5, p: 1 }
  const all = [...a.map((v) => ({ v, first: true })), ...b.map((v) => ({ v, first: false }))].sort((x, y) => x.v - y.v)
  let rankSum = 0
  let ties = 0
  for (let i = 0; i < all.length;) {
    let j = i
    while (j + 1 < all.length && all[j + 1].v === all[i].v) j++
    const rank = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) if (all[k].first) rankSum += rank
    const t = j - i + 1
    ties += t ** 3 - t
    i = j + 1
  }
  const n = n1 + n2
  const u = rankSum - (n1 * (n1 + 1)) / 2
  const mean = (n1 * n2) / 2
  const sd = Math.sqrt(((n1 * n2) / 12) * (n + 1 - ties / (n * (n - 1))))
  const superiority = u / (n1 * n2)
  if (!(sd > 0)) return { superiority, p: 1 }
  const diff = u - mean
  const z = (diff - Math.sign(diff) * 0.5) / sd
  return { superiority, p: Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))) }
}
