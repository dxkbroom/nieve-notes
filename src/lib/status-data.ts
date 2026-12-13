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

export const UPDATED = 'Dec 10, 2026, 3:05 PM (Managua time)'
export const MAIN = '716afc6'
export const REPO = 'https://github.com/dxkbroom/nieve'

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
      'Multiline, raw, char and byte literals, string views and text types, Display and Debug, interpolation, the evaluator, editor tooling, docs and the review fixes. The cold check got 6 to 8 percent slower, which task 017 follows up.',
    next: 'Nothing left.',
    progress: 1,
  },
  {
    id: 'run-cli',
    name: 'Run command line, usage-spec and scripts',
    branches: 'runtime/03 to runtime/07',
    lane: 'run',
    state: 'working',
    stateLabel: 'Rebasing',
    task: '004',
    prs: [{ n: 168 }, { n: 169 }, { n: 170 }, { n: 171 }, { n: 172 }],
    summary:
      'Entry signatures projected to usage-spec, shebang and completions, enums, Option, Vec and short flags, subcommand enums, and run -e, tasks, package defaults and the exit table.',
    next: 'Cursor is rebasing runtime/03 onto 716afc6 in nieve-runtime/. Then the planner runs the gate and merges bottom-up.',
    progress: 0.6,
  },
  {
    id: 'vm',
    name: 'VM foundation',
    branches: 'vm/01 to vm/03',
    lane: 'vm',
    state: 'working',
    stateLabel: 'Rebase in progress',
    task: '005',
    prs: [{ n: 162 }, { n: 163 }, { n: 164 }],
    summary: 'The vendored FuseVM 0.26.7 fork with a fuel check, HIR from checked bodies, and HIR lowered to Nieve IR with a textual dump.',
    next: 'Cursor rebases onto 716afc6 and moves the snapshot programs to examples/ir/. Then the planner gates and merges.',
    progress: 0.5,
  },
  {
    id: 'vm-run',
    name: 'VM chunks and running on the VM',
    branches: 'vm/04, vm/05',
    lane: 'vm',
    state: 'ready',
    stateLabel: 'Ready after rebase',
    task: '009',
    prs: [],
    summary: 'Bytecode chunks, including the integer overflow checks, and nieve run executing on the VM.',
    next: 'Cursor starts it once the VM foundation is rebased and merged.',
    progress: 0,
  },
  {
    id: 'host',
    name: 'Host operations',
    branches: 'host/01 to host/04',
    lane: 'run',
    state: 'ready',
    stateLabel: 'Ready after run stack',
    task: '008',
    prs: [],
    summary: 'Declared host operations and the synchronous sys packages: env, process, time, fs, terminal, random, signals and permissions.',
    next: 'Cursor starts it after the run command-line stack lands.',
    progress: 0,
  },
  {
    id: 'lint',
    name: 'Lint command',
    branches: 'lint/02',
    lane: 'tools',
    state: 'working',
    stateLabel: 'In progress',
    task: '010',
    prs: [],
    summary: 'nieve lint with a rule registry, levels from nieve.jsonc, and the first file-tier rules written in Rust.',
    next: 'Cursor is working in nieve-tools/ on lint/02-command.',
    progress: 0.1,
  },
  {
    id: 'test-runner',
    name: 'Test runner',
    branches: 'test/02',
    lane: 'test',
    state: 'working',
    stateLabel: 'In progress',
    task: '011',
    prs: [],
    summary: 'The nieve test runner: running tests, reporting, filtering and durations.',
    next: 'Cursor is working on it. assert_eq follows in task 016.',
    progress: 0.1,
  },
  {
    id: 'test-eq',
    name: 'Test equality',
    branches: 'test/02b',
    lane: 'test',
    state: 'ready',
    stateLabel: 'Ready',
    task: '016',
    prs: [],
    summary: 'assert_eq and assert_ne with printed diffs of both operands, using Equatable and Debug from strings.',
    next: 'Cursor takes it after the runner.',
    progress: 0,
  },
  {
    id: 'req',
    name: 'Requirements',
    branches: 'req/01 to req/04',
    lane: 'req',
    state: 'working',
    stateLabel: 'In progress',
    task: '012',
    prs: [],
    summary: 'Requirement syntax, resolution and checking for mandatory requirements.',
    next: 'Cursor created nieve-req/ on req/01-syntax from 716afc6.',
    progress: 0.05,
  },
  {
    id: 'lib-features',
    name: 'Library language features',
    branches: 'lib/01 to lib/07',
    lane: 'lib',
    state: 'working',
    stateLabel: 'In progress',
    task: '013',
    prs: [],
    summary: 'Trait default bodies, effect forwarding, operations through traits, the Option::Some lambda fix, field visibility and overflow traps.',
    next: 'Cursor created nieve-lib/ on lib/01-trait-defaults from 716afc6.',
    progress: 0.05,
  },
  {
    id: 'lib-methods',
    name: 'Library methods',
    branches: 'lib/08 to lib/12',
    lane: 'lib',
    state: 'blocked',
    stateLabel: 'Blocked on lib/01 to 07',
    task: '014',
    prs: [],
    summary: 'Methods for String, Option, Result and the nine bundled collections, written in Nieve, including joined(with:), wrapping_* and checked_*.',
    next: 'Starts when task 013 merges.',
    progress: 0,
  },
  {
    id: 'fmt',
    name: 'Formatter',
    branches: 'fmt/01 to fmt/03',
    lane: 'tools',
    state: 'ready',
    stateLabel: 'Ready after lint/02',
    task: '015',
    prs: [],
    summary: 'The formatter printer, comments and nieve fmt.',
    next: 'Cursor starts it after the lint command.',
    progress: 0,
  },
  {
    id: 'perf',
    name: 'Cold-check performance',
    branches: 'perf/01-cold-check',
    lane: 'perf',
    state: 'working',
    stateLabel: 'In progress',
    task: '017',
    prs: [],
    summary: 'Profile the 8,000-function cold check after strings and bring it back within the 3 percent budget.',
    next: 'Cursor created nieve-perf/ on perf/01-cold-check, with nieve-perf-baseline/ for comparison.',
    progress: 0.05,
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
  { id: 'strings', name: 'strings', worktree: 'none', prefixes: 'str/', tasks: 'none', state: 'merged', stateLabel: 'Done', note: 'The strings stack is merged. nieve-strings-impl/ is stale.' },
  { id: 'run', name: 'run', worktree: 'nieve-runtime/', prefixes: 'runtime/, host/', tasks: '004, then 008', state: 'working', stateLabel: 'Rebasing', note: 'runtime/03 is mid-rebase onto 716afc6, with conflicts fixed.' },
  { id: 'vm', name: 'vm', worktree: 'nieve-vm/', prefixes: 'vm/, async/', tasks: '005, then 009', state: 'working', stateLabel: 'Rebasing', note: 'Still on vm/03-ir at 1c69027 when checked.' },
  { id: 'tools', name: 'tools', worktree: 'nieve-tools/', prefixes: 'lint/, fmt/', tasks: '010, then 015', state: 'working', stateLabel: 'In progress', note: 'On lint/02-command from 716afc6.' },
  { id: 'test', name: 'test', worktree: 'nieve-test/', prefixes: 'test/', tasks: '011, then 016', state: 'working', stateLabel: 'In progress', note: 'Task 011 is marked in progress.' },
  { id: 'req', name: 'req', worktree: 'nieve-req/', prefixes: 'req/', tasks: '012', state: 'working', stateLabel: 'In progress', note: 'Worktree created on req/01-syntax from 716afc6.' },
  { id: 'lib', name: 'lib', worktree: 'nieve-lib/', prefixes: 'lib/', tasks: '013, then 014', state: 'working', stateLabel: 'In progress', note: 'Worktree created on lib/01-trait-defaults from 716afc6.' },
  { id: 'perf', name: 'perf', worktree: 'nieve-perf/', prefixes: 'perf/', tasks: '017', state: 'working', stateLabel: 'In progress', note: 'Worktree created on perf/01-cold-check from 716afc6.' },
]

export const NEXT: string[] = [
  'Cursor finishes rebasing the run stack (#168 to #172) and the VM stack (#162 to #164) onto 716afc6. The planner gates and merges them bottom-up.',
  'Cursor continues the lanes it started: lint/02, the test runner, requirements, the library features and the performance fix.',
  'Host operations follow the run stack, vm/04 and vm/05 follow the VM stack, the formatter follows lint/02, and the library methods follow lib/01 to lib/07.',
  'Async and the ported luastd corpus start once vm/06 and req/05 are on main.',
]
