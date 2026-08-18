const MAX_MESSAGE_LENGTH = 2000
const MAX_HISTORY = 24
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isConversationId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value)
}

export function sanitizeText(value: unknown, max = MAX_MESSAGE_LENGTH): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\u0000/g, '').trim().slice(0, max)
}

export function clampHistory<T>(messages: T[]): T[] {
  if (messages.length <= MAX_HISTORY) return messages
  return messages.slice(-MAX_HISTORY)
}

export function sanitizeIdList(value: unknown, maxItems = 8, maxLen = 80): string[] {
  if (!Array.isArray(value)) return []
  const ids: string[] = []
  for (const item of value.slice(0, maxItems)) {
    const id = sanitizeText(item, maxLen)
    if (id) ids.push(id)
  }
  return ids
}

export function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false
  const set = new Set(a)
  return b.every((id) => set.has(id))
}

export { MAX_MESSAGE_LENGTH }