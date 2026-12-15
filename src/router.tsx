import { createRouter } from '@tanstack/solid-router'
import { routeTree } from './routeTree.gen.ts'
import { NotFound } from './components/NotFound.tsx'

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    defaultNotFoundComponent: () => <NotFound />,
    scrollRestoration: true,
  })
}
