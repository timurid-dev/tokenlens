export function ellipsify(value: string, length = 4) {
  return value.length > length * 2 + 1 ? `${value.slice(0, length)}…${value.slice(-length)}` : value
}
