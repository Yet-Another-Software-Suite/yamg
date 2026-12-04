/**
 * The lines of `after` that are new or changed since `before`, as 0-based indexes into `after`.
 *
 * It keeps the longest run of lines the two share in order (the longest common subsequence), and
 * every line of `after` outside it is a changed line. Generated files are a few hundred lines, so
 * the quadratic table is small.
 */
export function changedLines(before: string[], after: string[]): number[] {
  const n = before.length
  const m = after.length
  // lcs[i][j] is the longest common subsequence of before[i..] and after[j..].
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }

  const changed: number[] = []
  let i = 0
  let j = 0
  while (j < m) {
    if (i < n && before[i] === after[j]) {
      i++
      j++
    } else if (i < n && lcs[i + 1][j] >= lcs[i][j + 1]) {
      i++ // A line of `before` that was removed.
    } else {
      changed.push(j)
      j++
    }
  }
  return changed
}
