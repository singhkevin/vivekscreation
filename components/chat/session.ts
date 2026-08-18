'use client'

const STORAGE_KEY = 'vc-chat-conversation-id'

export function getConversationId(): string {
  if (typeof window === 'undefined') return ''
  const existing = window.sessionStorage.getItem(STORAGE_KEY)
  if (existing) return existing
  const id = crypto.randomUUID()
  window.sessionStorage.setItem(STORAGE_KEY, id)
  return id
}