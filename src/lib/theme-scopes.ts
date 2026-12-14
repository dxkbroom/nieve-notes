import type { Scope } from 'nieve-highlight'

/** The parts of a Shiki theme this site needs. */
export interface ThemeRule {
  scope?: string | string[]
  settings?: { foreground?: string; fontStyle?: string }
}

export interface ThemeLike {
  fg?: string
  bg?: string
  colors?: Record<string, string | undefined>
  tokenColors?: ThemeRule[]
  settings?: ThemeRule[]
}

export interface ScopeStyle {
  color?: string
  fontStyle?: string
}

/** TextMate scopes to try for each capture, most specific first. */
const CANDIDATES: Record<Scope, string[]> = {
  keyword: ['keyword', 'storage.type', 'storage.modifier'],
  'keyword.function': ['keyword.function', 'keyword', 'storage.type.function', 'storage.type'],
  'constant.builtin': ['constant.language', 'constant', 'keyword'],
  comment: ['comment'],
  number: ['constant.numeric', 'constant'],
  string: ['string', 'string.quoted'],
  'string.escape': ['constant.character.escape', 'string.escape', 'string'],
  character: ['string.quoted', 'string', 'constant.character'],
  'punctuation.special': ['punctuation.special', 'constant.character.escape', 'punctuation'],
  type: ['entity.name.type', 'support.type', 'storage.type'],
  'type.interface': ['entity.name.type.interface', 'entity.name.type', 'support.type'],
  property: ['variable.other.property', 'entity.other.attribute-name', 'variable.other'],
  function: ['entity.name.function', 'support.function', 'variable.function'],
  'function.call': ['variable.function', 'entity.name.function', 'support.function'],
  'function.builtin': ['support.function', 'entity.name.function'],
  attribute: ['entity.other.attribute-name', 'entity.name.function'],
  'variable.parameter': ['variable.parameter', 'variable'],
  operator: ['keyword.operator', 'punctuation'],
  label: ['entity.name.label', 'punctuation'],
  none: [],
}

interface Rule {
  selectors: string[]
  foreground?: string
  fontStyle?: string
}

const segments = (selector: string) => selector.split('.').length

function themeRules(theme: ThemeLike): Rule[] {
  const rules: Rule[] = []
  for (const entry of theme.tokenColors ?? theme.settings ?? []) {
    if (!entry.scope) continue
    const selectors = (Array.isArray(entry.scope) ? entry.scope : [entry.scope])
      .flatMap((scope) => scope.split(','))
      .map((scope) => scope.trim())
      .filter(Boolean)
    if (selectors.length) {
      rules.push({ selectors, foreground: entry.settings?.foreground, fontStyle: entry.settings?.fontStyle })
    }
  }
  return rules
}

/**
 * Resolve the highlighter's capture scopes against a Shiki theme. Colours are read at runtime so a
 * palette switch costs nothing beyond re-rendering, and Nieve matches every other language.
 */
export function scopeResolver(theme: ThemeLike): (scope: Scope) => ScopeStyle {
  const rules = themeRules(theme)
  const foreground = theme.fg ?? theme.colors?.['editor.foreground']
  const cache = new Map<Scope, ScopeStyle>()

  return (scope) => {
    const cached = cache.get(scope)
    if (cached) return cached

    const candidates = CANDIDATES[scope]
    let best: Rule | undefined
    let bestScore = -1
    for (let index = 0; index < candidates.length; index++) {
      const candidate = candidates[index]
      for (const rule of rules) {
        for (const selector of rule.selectors) {
          if (candidate !== selector && !candidate.startsWith(selector + '.')) continue
          // A more specific selector beats a broader one; the candidate order breaks ties.
          const score = segments(selector) * 1000 + (candidates.length - index)
          if (score >= bestScore) {
            best = rule
            bestScore = score
          }
        }
      }
    }

    const style: ScopeStyle = {}
    if (best?.foreground) style.color = best.foreground
    if (best?.fontStyle !== undefined) style.fontStyle = best.fontStyle
    if (style.color === undefined) style.color = foreground

    cache.set(scope, style)
    return style
  }
}
