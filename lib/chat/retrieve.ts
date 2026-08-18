import { getCatalog, getCatalogProductById, toProductCard } from './catalog'
import type { CatalogProduct, ProductCardData } from './types'

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'of',
  'to',
  'in',
  'on',
  'with',
  'about',
  'me',
  'my',
  'i',
  'need',
  'want',
  'please',
  'tell',
  'what',
  'which',
  'this',
  'that',
  'it',
  'its',
  'product',
  'products',
  'something',
  'do',
  'you',
  'have',
  'is',
  'are',
  'can',
  'your',
  'main',
  'show',
  'some',
])

const ALIASES: Record<string, string[]> = {
  mannequin: ['fiber-mannequins'],
  dummy: ['fiber-mannequins'],
  'dress form': ['dress-forms'],
  hanger: ['hangers'],
  bag: ['carry-bags'],
  'carry bag': ['carry-bags'],
  stand: ['clothing-stands'],
  rack: ['clothing-rack'],
  eas: ['eas-security'],
  'anti theft': ['eas-security'],
  antitheft: ['eas-security'],
  security: ['eas-security'],
  cover: ['ethnic-clothing-covers'],
  branding: ['store-branding'],
  signage: ['store-branding'],
  barcode: ['billing-solutions'],
  billing: ['billing-solutions'],
  steamer: ['retail-accessories'],
}

const FOLLOW_UP_RE =
  /^(it|this|that|this one|that one|the product|same one|and (the )?(sizes?|materials?|options?|specs?|price|cost|availability))$/i

export type RetrievalResult = {
  products: CatalogProduct[]
  explicitMatch: boolean
}

function singularize(word: string): string {
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`
  if (word.endsWith('sses') || word.endsWith('shes') || word.endsWith('ches')) {
    return word.slice(0, -2)
  }
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) {
    return word.slice(0, -1)
  }
  return word
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token))
    .map(singularize)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasWord(haystack: string, token: string): boolean {
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(token)}s?(?:$|[^a-z0-9])`, 'i')
  return pattern.test(haystack)
}

function aliasHits(query: string, tokens: string[], productId: string): boolean {
  const q = query.toLowerCase()
  for (const [alias, ids] of Object.entries(ALIASES)) {
    if (!ids.includes(productId)) continue
    if (hasWord(q, alias) || tokens.includes(singularize(alias))) return true
  }
  return false
}

function scoreProduct(product: CatalogProduct, query: string, tokens: string[]): number {
  const q = query.toLowerCase().trim()
  const name = product.name.toLowerCase()
  const slug = product.slug.toLowerCase()
  let score = 0

  if (name === q || product.id === q || slug === q) return 100
  if (singularize(name.replace(/\s+/g, '')) === singularize(q.replace(/\s+/g, '-'))) return 95

  if (aliasHits(q, tokens, product.id)) score += 80
  if (q && hasWord(name, q)) score += 70
  if (q && hasWord(slug.replace(/-/g, ' '), q)) score += 60

  for (const token of tokens) {
    if (hasWord(name, token)) score += 28
    if (hasWord(slug.replace(/-/g, ' '), token) || slug === token || slug.endsWith(`-${token}`)) {
      score += 24
    }
    if (product.variants.some((variant) => hasWord(variant, token))) score += 8
  }

  return score
}

function queryNamesAProduct(query: string, tokens: string[]): boolean {
  if (tokens.length === 0) return false
  const q = query.toLowerCase()
  if (Object.keys(ALIASES).some((alias) => hasWord(q, alias))) return true
  return getCatalog().some((product) => {
    const name = product.name.toLowerCase()
    return tokens.some(
      (token) =>
        hasWord(name, token) ||
        hasWord(product.slug.replace(/-/g, ' '), token) ||
        product.id === token
    )
  })
}

export function retrieveProducts(
  query: string,
  options?: { currentProductId?: string; limit?: number }
): RetrievalResult {
  const catalog = getCatalog()
  const limit = options?.limit ?? 3
  const trimmed = query.trim()
  const tokens = tokenize(trimmed)
  const current = options?.currentProductId
    ? getCatalogProductById(options.currentProductId)
    : undefined
  const namesProduct = queryNamesAProduct(trimmed, tokens)
  const isFollowUp =
    FOLLOW_UP_RE.test(trimmed) ||
    (!namesProduct && /^(what|how|is|are|does|can|and)\b/i.test(trimmed))

  if ((!trimmed || FOLLOW_UP_RE.test(trimmed) || tokens.length === 0) && current) {
    return { products: [current], explicitMatch: false }
  }

  const ranked = catalog
    .map((product) => ({ product, score: scoreProduct(product, trimmed, tokens) }))
    .filter((entry) => entry.score >= 40)
    .sort((a, b) => b.score - a.score)

  if (ranked.length > 0) {
    const topScore = ranked[0].score
    const products = ranked
      .filter((entry) => entry.score >= Math.max(40, topScore * 0.7))
      .slice(0, limit)
      .map((entry) => entry.product)
    return { products, explicitMatch: true }
  }

  if (current && isFollowUp) {
    return { products: [current], explicitMatch: false }
  }

  return { products: [], explicitMatch: false }
}

export function retrieveProductCards(
  query: string,
  options?: { currentProductId?: string; limit?: number }
): ProductCardData[] {
  return retrieveProducts(query, options).products.map(toProductCard)
}