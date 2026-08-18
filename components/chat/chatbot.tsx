'use client'

import dynamic from 'next/dynamic'
import { MessageCircle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { trackChatEvent } from './analytics'
import { getConversationId } from './session'

const ChatPanel = dynamic(
  () => import('./chat-panel').then((mod) => mod.ChatPanel),
  { ssr: false, loading: () => null }
)

export function Chatbot() {
  const [open, setOpen] = useState(false)
  const [conversationId, setConversationId] = useState('')

  useEffect(() => {
    setConversationId(getConversationId())
  }, [])

  const openChat = useCallback(() => {
    setOpen(true)
    trackChatEvent('chat_opened', { conversationId: getConversationId() })
  }, [])

  const closeChat = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeChat()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open, closeChat])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-end p-0 sm:p-6">
      <div className="pointer-events-auto flex flex-col items-end gap-3">
        {open && conversationId ? (
          <div className="h-[100dvh] w-screen sm:h-[640px] sm:max-h-[calc(100dvh-7rem)] sm:w-[400px]">
            <ChatPanel conversationId={conversationId} onClose={closeChat} />
          </div>
        ) : null}
        {!open ? (
          <button
            type="button"
            onClick={openChat}
            className="chat-fab mb-4 mr-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg transition-transform hover:bg-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 sm:mb-0 sm:mr-0"
            aria-label="Open product assistant"
            aria-expanded={false}
          >
            <MessageCircle className="h-6 w-6" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  )
}