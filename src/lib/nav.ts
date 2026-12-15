import { notes, type Heading, type Note } from './content.ts'

export type TabId = 'kb' | 'language' | 'handoff'

export type Tab = {
  id: TabId
  label: string
  blurb: string
  /** Notes pinned above the tree, in order. */
  pinned: string[]
  /** Top-level notes (and, for the knowledge base, folders) in a fixed order. */
  order: string[]
  foldersFirst: boolean
  /** Where the "start here" link goes. */
  start: string
}

export const TABS: Tab[] = [
  {
    id: 'kb',
    label: 'Runtime KB',
    blurb: 'How Nieve gets a runtime: research on the sources, design proposals, decisions and the ship plan.',
    pinned: ['tldr', 'status', 'ship-plan'],
    order: ['research', 'design', 'discussion'],
    foldersFirst: true,
    start: 'status',
  },
  {
    id: 'language',
    label: 'Language',
    blurb: 'Language design notes: strings, control flow, compile-time features, the library batch and the stack plans.',
    pinned: [],
    order: ['architecture-review', 'pattern-matching-syntax', 'errors-stack-syntax', 'per-item-ast-plan', 'session-salsa-plan', 'strings', 'control-flow', 'compile-time', 'library-methods', 'stack-plans'],
    foldersFirst: false,
    start: 'language--strings--00-overview',
  },
  {
    id: 'handoff',
    label: 'Handoff',
    blurb: 'The planner and the worker worker protocol: current state, log, questions, task briefs and reports.',
    pinned: [],
    order: ['README', 'STATE', 'PROTOCOL', 'LOG', 'QUESTIONS', 'STRINGS-NOTES', 'tasks', 'reports'],
    foldersFirst: false,
    start: 'handoff--state',
  },
]

export const FOLDERS: Record<string, { label: string; blurb: string }> = {
  research: { label: 'Research', blurb: 'What the sources say, with citations.' },
  design: { label: 'Design', blurb: 'Proposals built on the research, pending review.' },
  discussion: { label: 'Discussion', blurb: 'Decisions, open questions and the running log.' },
  tasks: { label: 'Tasks', blurb: 'One brief per task, with a status line.' },
  reports: { label: 'Reports', blurb: 'The worker report for each task.' },
  strings: { label: 'Strings', blurb: 'String literals, interpolation and text types.' },
  'control-flow': { label: 'Control flow', blurb: 'Match, patterns, loops and defer.' },
  'compile-time': { label: 'Compile time', blurb: 'Compiler magic and user attributes.' },
  'library-methods': { label: 'Library methods', blurb: 'The core library methods batch.' },
  'stack-plans': { label: 'Stack plans', blurb: 'Enums, callables, methods and errors in eight stacks.' },
}

export function tabById(id: string): Tab | undefined {
  return TABS.find((t) => t.id === id)
}

export type PageNode = { type: 'page'; note: Note }
export type FolderNode = {
  type: 'folder'
  /** Unique id, e.g. language/strings. */
  id: string
  name: string
  label: string
  blurb: string
  children: TreeNode[]
  /** Pages below, at any depth. */
  count: number
}
export type TreeNode = PageNode | FolderNode

function titleCase(name: string): string {
  const words = name.replace(/[-_]+/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function rank(tab: Tab, key: string): number {
  const i = tab.order.indexOf(key)
  return i < 0 ? 1000 : i
}

function sortNodes(tab: Tab, nodes: TreeNode[], top: boolean): void {
  const pages = nodes.filter((n): n is PageNode => n.type === 'page')
  const folders = nodes.filter((n): n is FolderNode => n.type === 'folder')
  pages.sort(
    (a, b) =>
      (top ? rank(tab, a.note.file) - rank(tab, b.note.file) : 0) ||
      a.note.order - b.note.order ||
      a.note.file.localeCompare(b.note.file, undefined, { numeric: true }),
  )
  folders.sort((a, b) => (top ? rank(tab, a.name) - rank(tab, b.name) : 0) || a.label.localeCompare(b.label))
  nodes.length = 0
  nodes.push(...(tab.foldersFirst ? [...folders, ...pages] : [...pages, ...folders]))
  for (const f of folders) sortNodes(tab, f.children, false)
}

function buildTree(tab: Tab): TreeNode[] {
  const root: TreeNode[] = []
  const folderAt = (children: TreeNode[], tabId: string, path: string[]): TreeNode[] => {
    let level = children
    path.forEach((name, i) => {
      const id = tabId + '/' + path.slice(0, i + 1).join('/')
      let f = level.find((n): n is FolderNode => n.type === 'folder' && n.id === id)
      if (!f) {
        const meta = FOLDERS[name]
        f = { type: 'folder', id, name, label: meta?.label ?? titleCase(name), blurb: meta?.blurb ?? '', children: [], count: 0 }
        level.push(f)
      }
      f.count++
      level = f.children
    })
    return level
  }
  for (const note of notes) {
    if (note.tab !== tab.id || tab.pinned.includes(note.slug)) continue
    folderAt(root, tab.id, note.folder).push({ type: 'page', note })
  }
  sortNodes(tab, root, true)
  return root
}

const TREES = new Map<TabId, TreeNode[]>(TABS.map((t) => [t.id, buildTree(t)]))

export function treeOf(tab: Tab): TreeNode[] {
  return TREES.get(tab.id) ?? []
}

export function pinnedOf(tab: Tab): Note[] {
  return tab.pinned.map((slug) => notes.find((n) => n.slug === slug)).filter((n): n is Note => !!n)
}

/** Every page of a tab in reading order: pinned first, then the tree depth first. */
export function pagesOf(tab: Tab): Note[] {
  const out = [...pinnedOf(tab)]
  const walk = (nodes: TreeNode[]) => {
    for (const n of nodes) {
      if (n.type === 'page') out.push(n.note)
      else walk(n.children)
    }
  }
  walk(treeOf(tab))
  return out
}

export function tabOfNote(note: Note): Tab | undefined {
  return tabById(note.tab)
}

/** Folder ids from the outermost to the innermost folder that holds the note. */
export function ancestorIds(note: Note): string[] {
  return note.folder.map((_, i) => note.tab + '/' + note.folder.slice(0, i + 1).join('/'))
}

export function folderLabel(name: string): string {
  return FOLDERS[name]?.label ?? titleCase(name)
}

export function neighbours(note: Note): { prev?: Note; next?: Note } {
  const tab = tabOfNote(note)
  if (!tab) return {}
  const pages = pagesOf(tab)
  const i = pages.findIndex((n) => n.slug === note.slug)
  if (i < 0) return {}
  return { prev: pages[i - 1], next: pages[i + 1] }
}

export function countIn(tab: Tab): number {
  return notes.filter((n) => n.tab === tab.id).length
}

/** The tab a path belongs to: /section/<id> or /notes/<slug>. */
export function tabOfPath(pathname: string): Tab | undefined {
  const sec = /^\/section\/([^/]+)/.exec(pathname)
  if (sec) return tabById(decodeURIComponent(sec[1]))
  const note = /^\/notes\/([^/]+)/.exec(pathname)
  if (note) {
    const slug = decodeURIComponent(note[1])
    const n = notes.find((x) => x.slug === slug)
    return n ? tabOfNote(n) : undefined
  }
  return undefined
}

export function slugOfPath(pathname: string): string {
  const m = /^\/notes\/([^/]+)/.exec(pathname)
  return m ? decodeURIComponent(m[1]) : ''
}

export type SearchEntry = {
  note: Note
  tab: string
  where: string
  title: string
  summary: string
  headings: Heading[]
}

export const SEARCH_INDEX: SearchEntry[] = notes.map((note) => ({
  note,
  tab: tabOfNote(note)?.label ?? 'Notes',
  where: [tabOfNote(note)?.label ?? 'Notes', ...note.folder.map(folderLabel)].join(' › '),
  title: note.title,
  summary: note.summary,
  headings: note.headings,
}))

export type SearchHit = { entry: SearchEntry; heading?: Heading; score: number }

export function search(query: string, limit = 30): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return []
  const hits: SearchHit[] = []
  for (const entry of SEARCH_INDEX) {
    const title = entry.title.toLowerCase()
    const file = entry.note.file.toLowerCase()
    const summary = entry.summary.toLowerCase()
    let score = 0
    let heading: Heading | undefined
    let ok = true
    for (const t of terms) {
      let s = 0
      if (title.startsWith(t)) s = 14
      else if (title.includes(t) || file.includes(t)) s = 10
      const h = entry.headings.find((x) => x.text.toLowerCase().includes(t))
      if (h && s < 6) {
        s = 6
        heading ??= h
      }
      if (s < 3 && summary.includes(t)) s = 3
      if (s < 1 && entry.note.text.includes(t)) s = 1
      if (s === 0) {
        ok = false
        break
      }
      score += s
    }
    if (ok) hits.push({ entry, heading, score })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit)
}


/** DOM id of a folder block on a section landing page. */
export function folderAnchor(folderId: string): string {
  return 'f-' + folderId.replace(/\//g, '-')
}
