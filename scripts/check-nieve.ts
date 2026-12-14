/**
 * Parse every Nieve fence in content/ with the same grammar the site highlights with.
 *
 * A fence is skipped when its info string contains `unchecked`. Those are deliberate:
 * proposed syntax, pseudo-code, or a lowering that is not a Nieve program.
 */
import { highlightNieve, init } from 'nieve-highlight'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const content = fileURLToPath(new URL('../content', import.meta.url))
const FENCE = /^```(nieve|nv)\b(.*)$/
const CLOSE = /^```\s*$/

const files: string[] = []
function walk(directory: string) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry)
    if (statSync(path).isDirectory()) walk(path)
    else if (path.endsWith('.md') || path.endsWith('.mdx')) files.push(path)
  }
}
walk(content)

interface Failure {
  file: string
  line: number
  column: number
  message: string
  source: string
}

const failures: Failure[] = []
let checked = 0
let skipped = 0

await init()

for (const file of files.sort()) {
  const lines = readFileSync(file, 'utf8').split('\n')
  for (let index = 0; index < lines.length; index++) {
    const open = FENCE.exec(lines[index])
    if (!open) continue
    const start = index
    let end = index + 1
    while (end < lines.length && !CLOSE.test(lines[end])) end++
    const body = lines.slice(start + 1, end).join('\n')
    index = end
    if (/\bunchecked\b/.test(open[2])) {
      skipped++
      continue
    }
    const result = await highlightNieve(body)
    checked++
    if (!result.hasError) continue
    const first = result.errors[0]
    const bodyLines = body.split('\n')
    failures.push({
      file: relative(content, file),
      line: start + 2 + first.line,
      column: first.column + 1,
      message: first.message,
      source: (bodyLines[first.line] ?? '').trim(),
    })
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(`${failure.file}:${failure.line}:${failure.column} ${failure.message}\n  ${failure.source}`)
  }
  console.error(`\n${failures.length} of ${checked} checked Nieve fences do not parse.`)
  process.exit(1)
}

console.log(`Checked ${checked} Nieve fences; ${skipped} marked unchecked.`)
