/** Data for the interactive status dashboard. Edit this file when the state changes. */

export type State = 'merged' | 'working' | 'rebase' | 'ready' | 'blocked' | 'later' | 'deferred'

export type Pr = { n: number; label?: string }

export type Stack = {
  id: string
  name: string
  branches: string
  lane: string
  state: State
  stateLabel: string
  task?: string
  prs: Pr[]
  summary: string
  next: string
  /** Rough share of the stack that is on main, 0 to 1, for the progress bar. */
  progress: number
}

export type Lane = {
  id: string
  name: string
  worktree: string
  prefixes: string
  tasks: string
  state: State
  stateLabel: string
  note: string
}

export const UPDATED = 'Dec 14, 2026, ~6:05 PM (Managua time)'
export const MAIN = 'ea858bf'
export const REPO = 'https://github.com/dxkbroom/nieve'
export const OPEN_PRS = 3

/** When a stack landed on main. "evening" is Dec 14, "dawn" Dec 13 morning, "night" Dec 12/13, "earlier" Dec 10. Times are Managua time. */
export type Merge = {
  stack: string
  commit: string
  at: string
  batch: 'evening' | 'dawn' | 'night' | 'earlier'
  label: string
}

export const MERGES: Merge[] = [
  { stack: 'strings', commit: '716afc6', at: '2026-12-10', batch: 'earlier', label: 'Dec 10' },
  { stack: 'run-mvp', commit: '1f3d201', at: '2026-12-10', batch: 'earlier', label: 'Dec 10' },
  { stack: 'config', commit: 'a751f54', at: '2026-12-10', batch: 'earlier', label: 'Dec 10' },
  { stack: 'test-attrs', commit: '4d6db18', at: '2026-12-10', batch: 'earlier', label: 'Dec 10' },
  { stack: 'vm', commit: '70c4b82', at: '2026-12-12 23:10', batch: 'night', label: 'Dec 12, 11:10 PM' },
  { stack: 'run-cli', commit: '4221825', at: '2026-12-12 23:23', batch: 'night', label: 'Dec 12, 11:23 PM' },
  { stack: 'lint', commit: 'a3df69e', at: '2026-12-12 23:38', batch: 'night', label: 'Dec 12, 11:38 PM' },
  { stack: 'test-runner', commit: 'f0acb67', at: '2026-12-12 23:53', batch: 'night', label: 'Dec 12, 11:53 PM' },
  { stack: 'perf', commit: 'f21d03d', at: '2026-12-13 00:29', batch: 'night', label: 'Dec 13, 12:29 AM' },
  { stack: 'lib-features', commit: '63d1b53', at: '2026-12-13 00:45', batch: 'night', label: 'Dec 13, 12:45 AM' },
  { stack: 'req', commit: 'a5a4711', at: '2026-12-13 01:03', batch: 'night', label: 'Dec 13, 1:03 AM' },
  { stack: 'test-eq', commit: '9e95b29', at: '2026-12-13 03:35', batch: 'dawn', label: 'Dec 13, 3:35 AM' },
  { stack: 'host', commit: '4cd05de', at: '2026-12-13 04:11', batch: 'dawn', label: 'Dec 13, 4:11 AM' },
  { stack: 'lib-methods', commit: '06ecfe9', at: '2026-12-13 04:14', batch: 'dawn', label: 'Dec 13, 4:14 AM' },
  { stack: 'vm-run', commit: '4f87ee7', at: '2026-12-13 04:49', batch: 'dawn', label: 'Dec 13, 4:49 AM (fusevm fix #209 at 3:51 AM as e9de52d)' },
  {
    stack: 'vm-cutover',
    commit: 'ea858bf',
    at: '2026-12-14 18:04',
    batch: 'evening',
    label: 'Dec 14, 6:04 PM (32 PRs, #213–#245)',
  },
]

export const stackById = (id: string) => STACKS.find((s) => s.id === id)

/** Numbers the dashboards and stat tiles read, so the status and TL;DR pages never disagree. */
export function stackStats() {
  const shipped = STACKS.filter((s) => s.state !== 'deferred')
  const night = MERGES.filter((m) => m.batch === 'night')
  const nightPrs = night.reduce((n, m) => n + (stackById(m.stack)?.prs.length ?? 0), 0)
  return {
    total: shipped.length,
    merged: shipped.filter((s) => s.state === 'merged').length,
    working: STACKS.filter((s) => s.state === 'working').length,
    later: STACKS.filter((s) => s.state === 'later').length,
    nightStacks: night.length,
    nightPrs,
  }
}

export const STATES: { id: State; label: string; dot: string; chip: string; bar: string }[] = [
  { id: 'merged', label: 'Merged', dot: 'bg-emerald-400', chip: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300', bar: 'bg-emerald-400' },
  { id: 'working', label: 'In progress', dot: 'bg-sky-400', chip: 'border-sky-500/40 bg-sky-500/10 text-sky-300', bar: 'bg-sky-400' },
  { id: 'rebase', label: 'Needs rebase', dot: 'bg-amber-400', chip: 'border-amber-500/40 bg-amber-500/10 text-amber-300', bar: 'bg-amber-400' },
  { id: 'ready', label: 'Ready', dot: 'bg-violet-400', chip: 'border-violet-500/40 bg-violet-500/10 text-violet-300', bar: 'bg-violet-400' },
  { id: 'blocked', label: 'Blocked', dot: 'bg-rose-400', chip: 'border-rose-500/40 bg-rose-500/10 text-rose-300', bar: 'bg-rose-400' },
  { id: 'later', label: 'Later', dot: 'bg-zinc-500', chip: 'border-zinc-600 bg-zinc-800/60 text-zinc-300', bar: 'bg-zinc-500' },
  { id: 'deferred', label: 'Deferred', dot: 'bg-zinc-700', chip: 'border-zinc-700 bg-zinc-900 text-zinc-500', bar: 'bg-zinc-700' },
]

export const STACKS: Stack[] = [
  {
    id: 'run-mvp',
    name: 'Run MVP and embedding',
    branches: 'runtime/01, runtime/02',
    lane: 'run',
    state: 'merged',
    stateLabel: 'Merged',
    prs: [{ n: 153 }, { n: 158 }],
    summary: 'A minimal nieve run on the tree evaluator, and nieve_embed::Engine so embedders can call script functions.',
    next: 'Nothing left.',
    progress: 1,
  },
  {
    id: 'config',
    name: 'Config',
    branches: 'lint/01-config',
    lane: 'tools',
    state: 'merged',
    stateLabel: 'Merged',
    prs: [{ n: 161 }],
    summary: 'The nieve_config crate and the generated nieve.jsonc schema.',
    next: 'Nothing left.',
    progress: 1,
  },
  {
    id: 'test-attrs',
    name: 'Tests, attributes',
    branches: 'test/01-attributes',
    lane: 'test',
    state: 'merged',
    stateLabel: 'Merged',
    prs: [{ n: 174 }],
    summary: 'The nv::test attributes, test discovery and nieve test --list.',
    next: 'Nothing left.',
    progress: 1,
  },
  {
    id: 'strings',
    name: 'Strings',
    branches: 'str/01 to str/09',
    lane: 'strings',
    state: 'merged',
    stateLabel: 'Merged',
    prs: [{ n: 152 }, { n: 154 }, { n: 156 }, { n: 157 }, { n: 160 }, { n: 166 }, { n: 167 }, { n: 175 }, { n: 176 }],
    summary:
      'Multiline, raw, char and byte literals, string views and text types, Display and Debug, interpolation, the evaluator, editor tooling, docs and the review fixes. The cold check got 6 to 8 percent slower; task 017 fixed that (merged).',
    next: 'Nothing left.',
    progress: 1,
  },
  {
    id: 'run-cli',
    name: 'Run command line, usage-spec and scripts',
    branches: 'runtime/03 to runtime/07',
    lane: 'run',
    state: 'merged',
    stateLabel: 'Merged',
    task: '004',
    prs: [{ n: 168 }, { n: 169 }, { n: 170 }, { n: 171 }, { n: 172 }],
    summary:
      'Entry signatures projected to usage-spec, shebang and completions, enums, Option, Vec and short flags, subcommand enums, and run -e, tasks, package defaults and the exit table.',
    next: 'Nothing left. Merged as 4221825.',
    progress: 1,
  },
  {
    id: 'vm',
    name: 'VM foundation',
    branches: 'vm/01 to vm/03',
    lane: 'vm',
    state: 'merged',
    stateLabel: 'Merged',
    task: '005',
    prs: [{ n: 162 }, { n: 163 }, { n: 164 }],
    summary: 'The vendored FuseVM 0.26.7 fork with a fuel check, HIR from checked bodies, and HIR lowered to Nieve IR with a textual dump.',
    next: 'Nothing left. Merged as 70c4b82. A flaky fusevm test needs a fix (see the log).',
    progress: 1,
  },
  {
    id: 'vm-run',
    name: 'VM chunks and running on the VM',
    branches: 'vm/04, vm/05',
    lane: 'vm',
    state: 'merged',
    stateLabel: 'Merged',
    task: '009',
    prs: [{ n: 209 }, { n: 210 }, { n: 211 }],
    summary: 'Bytecode chunks, including the integer overflow checks, and nieve run executing on the VM.',
    next: 'Merged as 4f87ee7 (the fusevm flake fix #209 first, as e9de52d). Superseded by the FuseVM cutover (018).',
    progress: 1,
  },
  {
    id: 'vm-cutover',
    name: 'FuseVM runtime and compile-time cutover',
    branches: 'vm/07 to vm/37',
    lane: 'vm',
    state: 'merged',
    stateLabel: 'Merged',
    task: '018',
    prs: [
      { n: 213 },
      { n: 214 },
      { n: 216 },
      { n: 217 },
      { n: 218 },
      { n: 219 },
      { n: 220 },
      { n: 221 },
      { n: 222 },
      { n: 223 },
      { n: 224 },
      { n: 225 },
      { n: 226 },
      { n: 227 },
      { n: 228 },
      { n: 229 },
      { n: 230 },
      { n: 231 },
      { n: 232 },
      { n: 233 },
      { n: 234 },
      { n: 235 },
      { n: 236 },
      { n: 237 },
      { n: 238 },
      { n: 239 },
      { n: 240 },
      { n: 241 },
      { n: 242 },
      { n: 243 },
      { n: 244 },
      { n: 245 },
    ],
    summary:
      'Parity, goldens, runtime switch, delete the tree runtime, then compile-time execution on FuseVM. One engine for run, test, embed and the checker.',
    next: 'Merged as ea858bf. Next vm work is Progress (vm/06), still unwritten. Recalibrate the absolute cold-check guard.',
    progress: 1,
  },
  {
    id: 'host',
    name: 'Host operations',
    branches: 'host/01 to host/04',
    lane: 'run',
    state: 'merged',
    stateLabel: 'Merged',
    task: '008',
    prs: [{ n: 204 }, { n: 205 }, { n: 206 }, { n: 207 }],
    summary: 'Declared host operations and the synchronous sys packages: env, process, time, fs, terminal, random, signals and permissions.',
    next: 'Merged as 4cd05de. The planner made fs.write refuse characters above U+00FF (they were silently truncated) and added write_text and append_text. Next: host/05 to host/07.',
    progress: 1,
  },
  {
    id: 'lint',
    name: 'Lint command',
    branches: 'lint/02',
    lane: 'tools',
    state: 'merged',
    stateLabel: 'Merged',
    task: '010',
    prs: [{ n: 178 }],
    summary: 'nieve lint with a rule registry, levels from nieve.jsonc, and the first file-tier rules written in Rust.',
    next: 'Nothing left. Merged as a3df69e.',
    progress: 1,
  },
  {
    id: 'test-runner',
    name: 'Test runner',
    branches: 'test/02',
    lane: 'test',
    state: 'merged',
    stateLabel: 'Merged',
    task: '011',
    prs: [{ n: 177 }],
    summary: 'The nieve test runner: running tests, reporting, filtering and durations.',
    next: 'Nothing left. Merged as f0acb67.',
    progress: 1,
  },
  {
    id: 'test-eq',
    name: 'Test equality',
    branches: 'test/02b',
    lane: 'test',
    state: 'merged',
    stateLabel: 'Merged',
    task: '016',
    prs: [{ n: 193 }],
    summary: 'assert_eq and assert_ne with printed diffs of both operands, using Equatable and Debug from strings.',
    next: 'Merged as 9e95b29. Follow-up: failed assert/check on a call evaluates its arguments twice.',
    progress: 1,
  },
  {
    id: 'req',
    name: 'Requirements',
    branches: 'req/01 to req/04',
    lane: 'req',
    state: 'merged',
    stateLabel: 'Merged',
    task: '012',
    prs: [{ n: 188 }, { n: 189 }, { n: 190 }, { n: 191 }],
    summary: 'Requirement syntax, declarations, inference of requirement sets, and provide and satisfy, for mandatory requirements.',
    next: 'req/01 to req/04 merged as a5a4711. Tasks for req/05 to req/08 are not written yet.',
    progress: 1,
  },
  {
    id: 'lib-features',
    name: 'Library language features',
    branches: 'lib/01 to lib/07',
    lane: 'lib',
    state: 'merged',
    stateLabel: 'Merged',
    task: '013',
    prs: [{ n: 180 }, { n: 181 }, { n: 182 }, { n: 183 }, { n: 184 }, { n: 185 }, { n: 186 }],
    summary: 'Trait default bodies, effect forwarding, operations through traits, the Option::Some lambda fix, field visibility and overflow traps.',
    next: 'Nothing left. Merged as 63d1b53.',
    progress: 1,
  },
  {
    id: 'lib-methods',
    name: 'Library methods',
    branches: 'lib/08 to lib/12',
    lane: 'lib',
    state: 'merged',
    stateLabel: 'Merged',
    task: '014',
    prs: [{ n: 198 }, { n: 199 }, { n: 200 }, { n: 201 }, { n: 202 }],
    summary: 'Methods for String, Option, Result and the nine bundled collections, written in Nieve, including joined(with:), wrapping_* and checked_*.',
    next: 'Merged as 06ecfe9. Set algebra is deferred until inherent impls can carry when bounds.',
    progress: 1,
  },
  {
    id: 'fmt',
    name: 'Formatter',
    branches: 'fmt/01 to fmt/03',
    lane: 'tools',
    state: 'blocked',
    stateLabel: 'Changes requested',
    task: '015',
    prs: [{ n: 194 }, { n: 195 }, { n: 196 }],
    summary: 'The formatter printer, comments and nieve fmt.',
    next: 'Held: nieve fmt breaks 18 valid examples (keywords glued to return types, dropped pattern tokens) and refuses shebang files. Review on #196; back with the worker.',
    progress: 0,
  },
  {
    id: 'perf',
    name: 'Cold-check performance',
    branches: 'perf/01-cold-check',
    lane: 'perf',
    state: 'merged',
    stateLabel: 'Merged',
    task: '017',
    prs: [{ n: 179 }],
    summary: 'Profile the 8,000-function cold check after strings and bring it back within the 3 percent budget.',
    next: 'Merged as f21d03d on the worker\'s quiet numbers (+0.7 percent). Follow-up: recalibrate large_file_report and re-measure quietly.',
    progress: 1,
  },
  {
    id: 'async',
    name: 'Async tasks and the luastd corpus',
    branches: 'async/01 to async/07',
    lane: 'vm',
    state: 'later',
    stateLabel: 'Waits for vm/06 and req/05',
    prs: [],
    summary:
      'The scheduler with tasks, supervised and spawn returning Task<T, E>, cancellation, channels, select and flows, then the luastd kotlinx corpus ported to Nieve, first under a Rust harness and then as #[test] files.',
    next: 'Starts at rebase point R2, when vm/06 and req/05 are on main.',
    progress: 0,
  },
  {
    id: 'later',
    name: 'Later host, test, lint and formatter work',
    branches: 'host/05 to host/07, test/03 to test/13, lint/03 to lint/06, fmt/04, fmt/05, req/05 to req/08',
    lane: 'several',
    state: 'later',
    stateLabel: 'Not started',
    prs: [],
    summary: 'Streams, sys::net, grants with Cause::Denied, the rest of nieve test including property-based testing, fake data and coverage, Nieve lint rules, and the rest of the formatter and requirements.',
    next: 'The planner writes each task as its prerequisites land.',
    progress: 0,
  },
  {
    id: 'shell',
    name: 'Shell',
    branches: 'nieve sh',
    lane: 'none',
    state: 'deferred',
    stateLabel: 'Deferred',
    prs: [],
    summary: 'Nieve as a shell, and the shell language. Q3 stays open with it.',
    next: 'Not scheduled.',
    progress: 0,
  },
]

export const LANES: Lane[] = [
  { id: 'strings', name: 'strings', worktree: 'none', prefixes: 'str/', tasks: 'none', state: 'merged', stateLabel: 'Done', note: 'The strings stack is merged.' },
  { id: 'run', name: 'run', worktree: 'nieve-runtime/', prefixes: 'runtime/, host/', tasks: 'none yet', state: 'merged', stateLabel: 'Merged', note: '004 and 008 merged. host/05 to host/07 are not written yet.' },
  { id: 'vm', name: 'vm', worktree: 'nieve-vm/', prefixes: 'vm/, async/', tasks: 'none yet', state: 'merged', stateLabel: 'Merged', note: '005, 009 and 018 merged. FuseVM is the only engine. vm/06 (Progress) is not written yet.' },
  { id: 'tools', name: 'tools', worktree: 'nieve-tools/', prefixes: 'lint/, fmt/', tasks: '015', state: 'blocked', stateLabel: 'Changes requested', note: '010 merged. The formatter (015, #194 to #196) is held: it changes the meaning of valid programs.' },
  { id: 'test', name: 'test', worktree: 'nieve-test/', prefixes: 'test/', tasks: 'none yet', state: 'merged', stateLabel: 'Merged', note: '011 and 016 merged.' },
  { id: 'req', name: 'req', worktree: 'nieve-req/', prefixes: 'req/', tasks: 'none yet', state: 'merged', stateLabel: 'Merged', note: '012 merged. req/05 and later are not written yet.' },
  { id: 'lib', name: 'lib', worktree: 'nieve-lib/', prefixes: 'lib/', tasks: 'none yet', state: 'merged', stateLabel: 'Merged', note: '013 and 014 merged. Set algebra is next.' },
  { id: 'perf', name: 'perf', worktree: 'nieve-perf/', prefixes: 'perf/', tasks: 'none', state: 'merged', stateLabel: 'Merged', note: '017 merged. Follow-up on the large_file_report assert.' },
]

export const NEXT: string[] = [
  'Main is ea858bf. FuseVM cutover (018, 32 PRs) landed Dec 14 evening. Runtime and compile-time both run on FuseVM.',
  'The formatter (#194 to #196) is still held with changes requested: it breaks 18 valid examples.',
  'Write the next tasks: vm/06 Progress, req/05 and later, host/05 to host/07, set algebra, fmt/04 and fmt/05.',
  'Async and the ported luastd corpus start once vm/06 and req/05 are on main.',
  'Follow-ups: recalibrate the absolute cold-check guard (~286 ms), FuseVM parallel flakes, routes.nv execution, assert/check double-eval on failure.',
]
