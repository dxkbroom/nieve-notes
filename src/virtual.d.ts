declare module 'virtual:notes' {
  /** Metadata for every note under content/, built in vite.config.ts from one remark parse each. */
  const notes: import('./lib/content.ts').Note[]
  export default notes
}
