/// <reference types="vite/client" />
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/solid-router'
import type { JSX } from '@solidjs/web'
import { NotFound } from '~/components/NotFound'
import { Shell } from '~/components/Shell'
import appCss from '~/styles/app.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charset: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Nieve notes' },
      { name: 'description', content: 'Nieve notes: the runtime knowledge base, language design notes and the Cursor handoff.' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootLayout,
})

function RootLayout() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  )
}

function RootDocument(props: { children: JSX.Element }) {
  return (
    <html lang="en" class="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {props.children}
        <Scripts />
      </body>
    </html>
  )
}

