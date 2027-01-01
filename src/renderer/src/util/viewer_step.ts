/** The index after stepping by `by` in a list of `length`, or undefined at the ends (the shown picture stays). */
export function stepIndex(index: number, by: number, length: number): number | undefined {
  const next = index + by
  return next >= 0 && next < length ? next : undefined
}
