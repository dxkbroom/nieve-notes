/// <reference types="vite/client" />
import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/solid-router'
import type { JSX } from '@solidjs/web'
import { NotFound } from '~/components/NotFound.tsx'
import { Shell } from '~/components/Shell.tsx'
import { APPEARANCE_INIT } from '~/lib/appearance.ts'
import { SIDEBAR_INIT } from '~/lib/ui.ts'
import appCss from '~/styles/app.css?url'

const FAVICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="url(#g)"/><text x="16" y="23" font-family="sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="#09090b">N</text></svg>',
  )

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charset: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Nieve notes' },
      { name: 'description', content: 'Nieve notes: the runtime knowledge base, language design notes and the handoff.' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: FAVICON },
    ],
    scripts: [{ children: SIDEBAR_INIT }],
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
    <html lang="en">
      <head>
        <script innerHTML={APPEARANCE_INIT} />
        <HeadContent />
      </head>
      <body>
        {props.children}
        <Scripts />
      </body>
    </html>
  )
}

