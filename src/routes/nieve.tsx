import { createFileRoute } from '@tanstack/solid-router'
import { Home } from './index'

export const Route = createFileRoute('/nieve')({
  head: () => ({ meta: [{ title: 'Nieve notes' }] }),
  component: Home,
})
