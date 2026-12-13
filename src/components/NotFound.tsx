import { Link } from '@tanstack/solid-router'

export function NotFound() {
  return (
    <div class="mx-auto max-w-2xl py-24 text-center">
      <p class="text-sm uppercase tracking-widest text-zinc-500">404</p>
      <h1 class="mt-2 text-2xl font-semibold">No note here</h1>
      <Link to="/" class="mt-6 inline-block text-sky-400 hover:underline">Back to the index</Link>
    </div>
  )
}
