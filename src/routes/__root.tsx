/// <reference types="vite/client" />
import { HeadContent, Scripts, createRootRoute } from '@tanstack/solid-router'
import type { JSX } from '@solidjs/web'
import { NotFound } from '~/components/NotFound'
import { Sidebar } from '~/components/Sidebar'
import appCss from '~/styles/app.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charset: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Nieve runtime KB' },
      { name: 'description', content: 'Exploration notes on the Nieve IR, FuseVM, embedding and the host boundary.' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
})

function RootDocument(props: { children: JSX.Element }) {
  return (
    <html lang="en" class="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        <div class="root flex min-h-screen">
          <aside class="sticky top-0 hidden h-screen w-72 shrink-0 overflow-y-auto border-r border-zinc-800/80 bg-zinc-950 md:block">
            <Sidebar />
          </aside>
          <main class="min-w-0 flex-1">{props.children}</main>
        </div>
        <Scripts />
      </body>
    </html>
  )
}
