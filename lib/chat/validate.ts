const MAX_MESSAGE_LENGTH = 2000

export function sanitizeText(value: unknown, max = MAX_MESSAGE_LENGTH): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\u0000/g, '').trim().slice(0, max)
}

export function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length === 0 || a.length !== b.length) return false
  const set = new Set(a)
  return b.every((id) => set.has(id))
}
