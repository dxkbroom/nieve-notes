declare module 'virtual:mdx-sources' {
  /** The text of each .mdx file under content/, by path. Built in vite.config.ts. */
  const sources: Record<string, string>
  export default sources
}
