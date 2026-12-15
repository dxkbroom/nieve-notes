/** Citation tokens such as src/vm.rs:131-143, shared by the build plugins and the page components. */

export type Citation = { path: string; first?: string; last?: string; sha?: string }

const isDigits = (value: string) => value.length > 0 && [...value].every((c) => c >= '0' && c <= '9')

const isSha = (value: string) => value.length === 40 && [...value].every((c) => (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))

const isPathChar = (c: string) =>
  (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '.' || c === '_' || c === '-'

/** Reads src/vm.rs:131-143 or docs/architecture.md:21-35@<40 hex commit>. */
export function parseCitation(text: string): Citation | undefined {
  const value = text.trim()
  let rest = value
  let sha: string | undefined
  const at = rest.lastIndexOf('@')
  if (at > 0) {
    const tail = rest.slice(at + 1)
    if (!isSha(tail)) return undefined
    sha = tail
    rest = rest.slice(0, at)
  }
  let path = rest
  let first: string | undefined
  let last: string | undefined
  const colon = rest.lastIndexOf(':')
  if (colon > 0) {
    const range = rest.slice(colon + 1)
    const dash = range.indexOf('-')
    if (dash > 0) {
      first = range.slice(0, dash)
      last = range.slice(dash + 1)
    } else first = range
    if (!isDigits(first) || first.startsWith('0')) return undefined
    if (last !== undefined && (!isDigits(last) || last.startsWith('0') || Number(last) < Number(first))) return undefined
    path = rest.slice(0, colon)
  }
  const parts = path.split('/')
  if (parts.length < 2 || parts.some((part) => part === '' || part === '.' || part === '..' || ![...part].every(isPathChar))) return undefined
  const leaf = parts[parts.length - 1]
  const dot = leaf.lastIndexOf('.')
  if (dot <= 0 || dot === leaf.length - 1) return undefined
  return { path, first, last, sha }
}

/** Short hex ids such as 7a37d3d that need both a digit and a letter so plain words do not match. */
export function isCommitHash(value: string): boolean {
  if (value.length < 7 || value.length > 10) return false
  let digit = false
  let letter = false
  for (const c of value) {
    if (c >= '0' && c <= '9') digit = true
    else if (c >= 'a' && c <= 'f') letter = true
    else return false
  }
  return digit && letter
}
