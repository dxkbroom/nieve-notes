import { Link } from '@tanstack/solid-router'

export function NotFound() {
  return (
    <div class="mx-auto max-w-2xl px-6 py-24 text-center">
      <p class="text-sm tracking-widest text-zinc-500 uppercase">404</p>
      <h1 class="mt-2 text-2xl font-semibold text-zinc-100">No note here</h1>
      <p class="mt-2 text-sm text-zinc-500">Try the search (Ctrl or Cmd K) or start from the home page.</p>
      <Link to="/" class="mt-6 inline-block text-sky-400 hover:underline">Back to the home page</Link>
    </div>
  )
}

