/** Portuguese NIF check digit (mod 11, weights 9..2). */
export function isValidNif(d: string): boolean {
  if (!/^\d{9}$/.test(d)) return false
  const s = [...d.slice(0, 8)].reduce((a, c, i) => a + +c * (9 - i), 0) % 11
  return +d[8] === (s < 2 ? 0 : 11 - s)
}
