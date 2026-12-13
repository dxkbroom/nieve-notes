/**
 * Turns the body of a fenced ```ui block into plain data for a Solid component.
 *
 * A block looks like:
 *
 *   ```ui stats
 *   label: Open PRs
 *   value: 0
 *   tone: good
 *
 *   label: Stacks merged
 *   value: @merged
 *   ```
 *
 * The first word after "ui" names the component, key=value pairs after it are attributes. Bodies are
 * either records ("key: value" lines, a new record starts when a key repeats or after a blank line;
 * indented lines continue the previous value), a markdown table, or markdown.
 */
import { Marked } from 'marked'
import { MAIN, OPEN_PRS, UPDATED, stackStats } from './status-data'

export type Md = {
  /** Inline markdown to HTML. */
  inline: (src: string) => string
  /** Block markdown to HTML. */
  block: (src: string) => string
  /** A link target as written in a note, resolved to a site route when it names another note. */
  href: (href: string) => string
}

export type UiSpec = { name: string; attrs: Record<string, string> }

export function parseInfo(info: string): UiSpec | undefined {
  const m = /^ui\s+([a-z][\w-]*)(.*)$/i.exec(info.trim())
  if (!m) return undefined
  const attrs: Record<string, string> = {}
  for (const a of m[2].matchAll(/([\w-]+)=("([^"]*)"|\S+)/g)) attrs[a[1]] = a[3] ?? a[2]
  // Bare words are flags: "ui table sortable".
  for (const w of m[2].replace(/([\w-]+)=("[^"]*"|\S+)/g, '').trim().split(/\s+/)) if (w) attrs[w] = 'true'
  return { name: m[1], attrs }
}

export function records(body: string): Record<string, string>[] {
  const out: Record<string, string>[] = []
  let cur: Record<string, string> | undefined
  let key = ''
  let broke = false
  for (const raw of body.split('\n')) {
    if (!raw.trim()) {
      broke = true
      continue
    }
    const m = /^([a-z][\w-]*):\s?(.*)$/.exec(raw)
    if (m && !/^\s/.test(raw)) {
      if (!cur || broke || m[1] in cur) out.push((cur = {}))
      cur[m[1]] = m[2].trim()
      key = m[1]
    } else if (cur && key) {
      cur[key] += '\n' + raw.trim()
    }
    broke = false
  }
  return out
}

const tokens = (): Record<string, string> => {
  const s = stackStats()
  return {
    merged: String(s.merged),
    total: String(s.total),
    working: String(s.working),
    later: String(s.later),
    'night-stacks': String(s.nightStacks),
    'night-prs': String(s.nightPrs),
    main: MAIN,
    'open-prs': String(OPEN_PRS),
    updated: UPDATED,
  }
}

/** Replace @merged, @total and the other status tokens with the numbers from status-data.ts. */
export function fill(text: string): string {
  const t = tokens()
  return text.replace(/@([a-z][a-z-]*)/g, (all, k: string) => (k in t ? t[k] : all))
}

const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")

function table(body: string, md: Md) {
  const tok = new Marked({ gfm: true }).lexer(body).find((t) => t.type === 'table') as
    | { header: { text: string }[]; rows: { text: string }[][] }
    | undefined
  if (!tok) return undefined
  return {
    head: tok.header.map((h) => plainText(md.inline(h.text))),
    rows: tok.rows.map((r) => {
      const cells = r.map((c) => md.inline(c.text))
      return { cells, text: cells.map(plainText) }
    }),
  }
}

export function parseUi(spec: UiSpec, body: string, md: Md): unknown {
  const { name, attrs } = spec
  switch (name) {
    case 'stats':
      return {
        items: records(body).map((r) => ({
          label: fill(r.label ?? ''),
          value: fill(r.value ?? ''),
          hint: r.hint ? fill(r.hint) : undefined,
          tone: r.tone,
          href: r.href ? md.href(fill(r.href)) : undefined,
        })),
      }
    case 'callout':
      return { type: attrs.type ?? 'note', title: attrs.title ?? '', html: md.block(fill(body)) }
    case 'details':
      return { summary: attrs.summary ?? 'Details', html: md.block(body), open: attrs.open === 'true', tag: attrs.tag, tone: attrs.tone }
    case 'tabs': {
      const tabs: { title: string; html: string }[] = []
      let cur: { title: string; lines: string[] } | undefined
      const flush = () => cur && tabs.push({ title: cur.title, html: md.block(cur.lines.join('\n')) })
      for (const line of body.split('\n')) {
        const m = /^===\s+(.+?)\s*$/.exec(line)
        if (m) {
          flush()
          cur = { title: m[1], lines: [] }
        } else cur?.lines.push(line)
      }
      flush()
      return { tabs }
    }
    case 'links':
      return {
        items: records(body).map((r) => ({ title: r.title ?? r.href ?? '', href: md.href(r.href ?? '#'), desc: r.desc, kicker: r.kicker })),
      }
    case 'flow':
      return {
        vertical: attrs.vertical === 'true',
        steps: body
          .split('\n')
          .filter((l) => l.trim())
          .map((l) => {
            const [title, ...rest] = l.split('|')
            const [head, tone] = title.split('@')
            return { title: head.trim(), tone: tone?.trim(), html: rest.length ? md.inline(rest.join('|').trim()) : '' }
          }),
      }
    case 'timeline':
      return {
        items: records(body).map((r) => ({
          date: r.date ?? '',
          title: r.title ?? '',
          html: r.body ? md.inline(r.body) : '',
          tone: r.tone,
          commit: r.commit,
          prs: r.prs ? r.prs.split(/[,\s]+/).map((n) => Number(n.replace('#', ''))).filter(Boolean) : undefined,
        })),
      }
    case 'table': {
      const t = table(body, md)
      if (!t) return { error: 'ui table needs a markdown table' }
      return { ...t, sortable: attrs.sortable !== 'false', filter: attrs.filter ? attrs.filter === 'true' : t.rows.length > 7 }
    }
    case 'decisions': {
      const t = table(body, md)
      if (!t) return { error: 'ui decisions needs a markdown table' }
      const col = (...names: string[]) => t.head.findIndex((h) => names.includes(h.toLowerCase()))
      const [id, date, q, choice, why, tag] = [col('#', 'id'), col('date'), col('question'), col('decision', 'recommendation', 'choice'), col('reason', 'why'), col('status')]
      const at = (cells: string[], i: number) => (i >= 0 ? cells[i] : undefined)
      return {
        groupByDate: id < 0 && date >= 0,
        cards: t.rows.map((r) => ({
          id: id >= 0 ? r.text[id] : undefined,
          date: date >= 0 ? r.text[date] : undefined,
          question: q >= 0 ? r.text[q] : undefined,
          choice: at(r.cells, choice >= 0 ? choice : 0) ?? '',
          why: at(r.cells, why),
          tag: tag >= 0 ? r.text[tag] : undefined,
          text: r.text.join(' '),
        })),
      }
    }
    case 'merge-timeline':
      return { batch: attrs.batch ?? 'night' }
    case 'task-cards':
      return { state: attrs.state ?? 'working' }
    case 'stack-table':
    case 'status-board':
      return {}
    default:
      return { error: 'Unknown component "' + name + '"' }
  }
}
