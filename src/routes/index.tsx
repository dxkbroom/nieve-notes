import { Link, createFileRoute } from '@tanstack/solid-router'
import { For } from 'solid-js'
import { SECTIONS, notesIn } from '~/lib/content'

export const Route = createFileRoute('/')({
  component: Home,
})

const QUESTIONS = [
  ['What should the Nieve IR look like?', 'nieve-ir'],
  ['How does FuseVM work, and how would Nieve target it?', 'fusevm'],
  ['How do we make Nieve embeddable with a Monty-like API?', 'embedding-api'],
  ['Where does control pass between the host and Nieve?', 'host-boundary'],
  ['How do async, tasks and channels work?', 'async-concurrency'],
  ['How do hosts implement declared Nieve operations, streams included?', 'host-operations'],
  ['What does nieve run look like, and how does main become a CLI?', 'nieve-run'],
  ['Can Nieve be a shell language?', 'shell-language'],
] as const

function Home() {
  return (
    <div class="mx-auto max-w-4xl px-6 py-12">
      <p class="text-xs uppercase tracking-[0.25em] text-sky-400">Exploration</p>
      <h1 class="mt-2 text-3xl font-semibold text-white">Nieve runtime knowledge base</h1>
      <p class="mt-4 max-w-2xl leading-relaxed text-zinc-400">
        Notes from the conversation about how Nieve gets a runtime: the IR between the checker and the VM,
        FuseVM as the execution foundation, an embedding API in the style of Pydantic Monty, and where control
        crosses between a host application and a Nieve program. The second round adds structured concurrency, host
        operations with streaming, nieve run with usage-spec entry points, and Nieve as a shell language. This site
        lives outside the Nieve repo on purpose.
      </p>

      <h2 class="mt-12 text-sm font-semibold uppercase tracking-wider text-zinc-500">The questions</h2>
      <ol class="mt-4 grid gap-3 sm:grid-cols-2">
        <For each={QUESTIONS}>
          {(q, i) => (
            <li>
              <Link
                to="/notes/$slug"
                params={{ slug: q[1] }}
                class="block h-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 hover:border-sky-700"
              >
                <span class="text-xs text-zinc-500">Q{i() + 1}</span>
                <span class="mt-1 block text-zinc-100">{q[0]}</span>
              </Link>
            </li>
          )}
        </For>
      </ol>

      <For each={SECTIONS}>
        {(section) => (
          <section class="mt-12">
            <h2 class="text-sm font-semibold uppercase tracking-wider text-zinc-500">{section.label}</h2>
            <p class="mt-1 text-sm text-zinc-500">{section.blurb}</p>
            <ul class="mt-4 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
              <For each={notesIn(section.id)}>
                {(note) => (
                  <li>
                    <Link
                      to="/notes/$slug"
                      params={{ slug: note.slug }}
                      class="flex items-start justify-between gap-4 px-4 py-3 hover:bg-zinc-900"
                    >
                      <span>
                        <span class="block text-zinc-100">{note.title}</span>
                        <span class="block text-sm text-zinc-500">{note.summary}</span>
                      </span>
                      <span class="shrink-0 rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-400">
                        {note.status}
                      </span>
                    </Link>
                  </li>
                )}
              </For>
            </ul>
          </section>
        )}
      </For>
    </div>
  )
}
