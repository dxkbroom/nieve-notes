import book from '@primer/octicons/build/svg/book-16.svg?raw'
import check from '@primer/octicons/build/svg/check-16.svg?raw'
import chevronDown from '@primer/octicons/build/svg/chevron-down-16.svg?raw'
import chevronRight from '@primer/octicons/build/svg/chevron-right-16.svg?raw'
import code from '@primer/octicons/build/svg/code-16.svg?raw'
import file from '@primer/octicons/build/svg/file-16.svg?raw'
import folder from '@primer/octicons/build/svg/file-directory-16.svg?raw'
import handoff from '@primer/octicons/build/svg/git-pull-request-16.svg?raw'
import sidebar from '@primer/octicons/build/svg/sidebar-expand-16.svg?raw'
import close from '@primer/octicons/build/svg/x-16.svg?raw'
import type { TabId } from '~/lib/nav'

const icons = { book, check, chevronDown, chevronRight, code, file, folder, handoff, sidebar, close }

export const sectionIcon = { kb: 'book', language: 'code', handoff: 'handoff' } satisfies Record<TabId, keyof typeof icons>

export function NavIcon(props: { name: keyof typeof icons; class?: string }) {
  return <span class={'kb-nav-icon ' + (props.class ?? '')} aria-hidden="true" innerHTML={icons[props.name]} />
}
