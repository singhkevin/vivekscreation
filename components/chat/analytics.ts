'use client'

export function trackChatEvent(
  event: string,
  extra?: { conversationId?: string; productId?: string }
): void {
  if (typeof window === 'undefined') return
  void fetch('/api/chat/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, ...extra }),
  }).catch(() => {})
}