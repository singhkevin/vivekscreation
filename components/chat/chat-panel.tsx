'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { Send, Square, X } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { useEnquiryModal } from '@/components/contact/enquiry-modal-context'
import type { ChatAction, ChatUiPayload, ProductCardData } from '@/lib/chat/types'
import { planReply } from '@/lib/chat/plan-reply'
import { trackChatEvent } from './analytics'
import { ChatProductCard } from './product-card'

const WELCOME =
  "Hi! I'm your product assistant. I can help you find products, answer questions, compare options, or help you send an enquiry."

const QUICK_ACTIONS = [
  { label: 'Explore Products', text: 'Show me your main product categories.' },
  { label: 'Find the Right Product', text: 'I need help choosing a product for my store.' },
  { label: 'Ask About a Product', text: 'Tell me about your fiber mannequins.' },
  { label: 'Talk to Sales', text: 'I would like to talk to your sales team.' },
] as const

const FALLBACK =
  "Sorry, I'm having trouble responding right now. You can still use our enquiry form and our team will be happy to help."

type ChatUiMessage = UIMessage<never, { chatUi: ChatUiPayload }>

function textFromMessage(message: ChatUiMessage): string {
  return message.parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

function chatUiFromMessage(message: ChatUiMessage): ChatUiPayload | undefined {
  const part = message.parts.find((item) => item.type === 'data-chatUi')
  if (!part || part.type !== 'data-chatUi') return undefined
  return part.data
}

function productSetKey(products: ProductCardData[]): string {
  return products
    .map((product) => product.id)
    .sort()
    .join('|')
}

function lastShownProductIds(messages: ChatUiMessage[]): string[] {
  let last: string[] = []
  let lastKey = ''
  for (const message of messages) {
    if (message.role !== 'assistant') continue
    const ui = chatUiFromMessage(message)
    if (!ui?.showCards || ui.products.length === 0) continue
    const key = productSetKey(ui.products)
    if (key === lastKey) continue
    lastKey = key
    last = ui.products.map((product) => product.id)
  }
  return last
}

type ChatPanelProps = {
  conversationId: string
  onClose: () => void
}

export function ChatPanel({ conversationId, onClose }: ChatPanelProps) {
  const { openEnquiryModal } = useEnquiryModal()
  const [input, setInput] = useState('')
  const [currentProduct, setCurrentProduct] = useState<ProductCardData | null>(null)
  const [hasStarted, setHasStarted] = useState(false)
  const currentProductIdRef = useRef<string | undefined>(undefined)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const stickToBottomRef = useRef(true)
  const scrollFrameRef = useRef<number | null>(null)

  const transport = useMemo(
    () =>
      new DefaultChatTransport<ChatUiMessage>({
        api: '/api/chat',
        // Products are looked up here in the browser; /api/chat only adds the answer text.
        prepareSendMessagesRequest: ({ messages }) => {
          const lastUser = [...messages].reverse().find((message) => message.role === 'user')
          return {
            body: {
              conversationId,
              messages: messages
                .map((message) => ({ role: message.role, text: textFromMessage(message) }))
                .filter((message) => message.text)
                .slice(-24),
              ...planReply(lastUser ? textFromMessage(lastUser) : '', {
                currentProductId: currentProductIdRef.current,
                lastShownProductIds: lastShownProductIds(messages),
              }),
            },
          }
        },
      }),
    [conversationId]
  )

  const { messages, sendMessage, status, stop, error, setMessages, clearError } =
    useChat<ChatUiMessage>({
      id: conversationId,
      transport,
    })

  const isGenerating = status === 'submitted' || status === 'streaming'

  const scrollToBottom = useCallback((force = false) => {
    const el = listRef.current
    if (!el) return
    if (!force && !stickToBottomRef.current) return
    if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current)
    scrollFrameRef.current = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight
      scrollFrameRef.current = null
    })
  }, [])

  const handleListScroll = useCallback(() => {
    const el = listRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    stickToBottomRef.current = distance < 96
  }, [])

  useEffect(() => {
    currentProductIdRef.current = currentProduct?.id
  }, [currentProduct])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, status, scrollToBottom])

  useEffect(() => {
    return () => {
      if (scrollFrameRef.current !== null) cancelAnimationFrame(scrollFrameRef.current)
    }
  }, [])

  const trackedProductRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const latest = [...messages].reverse().find((message) => message.role === 'assistant')
    const ui = latest ? chatUiFromMessage(latest) : undefined
    if (!ui?.showCards || !ui.products[0]) return
    const product = ui.products[0]
    setCurrentProduct(product)
    if (trackedProductRef.current !== product.id) {
      trackedProductRef.current = product.id
      trackChatEvent('product_identified', {
        conversationId,
        productId: product.id,
      })
      if (ui.intent === 'product_recommendation') {
        trackChatEvent('product_recommended', {
          conversationId,
          productId: product.id,
        })
      }
    }
  }, [messages, conversationId])

  const openEnquiry = useCallback(
    (product?: ProductCardData, action: ChatAction = 'open_enquiry') => {
      const selected = product ?? currentProduct
      const questions = messages
        .filter((message) => message.role === 'user')
        .map(textFromMessage)
        .filter(Boolean)
        .slice(-6)

      const summaryLines = [
        `Customer is interested in ${selected?.name || 'Vivek\'s Creation products'}.`,
        selected ? `Product ID: ${selected.id}` : '',
        questions.length ? `Recent questions:\n- ${questions.join('\n- ')}` : '',
        `Requested action: ${action === 'request_quote' ? 'Quote' : 'Contact sales'}`,
        `Lead source: AI Chatbot`,
      ].filter(Boolean)

      trackChatEvent('enquiry_cta_clicked', {
        conversationId,
        productId: selected?.id,
      })

      openEnquiryModal({
        category: selected?.name,
        productId: selected?.id,
        productName: selected?.name,
        leadSource: 'ai_chatbot',
        conversationId,
        conversationSummary: summaryLines.join('\n'),
        message: selected
          ? `I am interested in ${selected.name} and would like more information.`
          : 'I would like more information and a quote.',
      })
    },
    [conversationId, currentProduct, messages, openEnquiryModal]
  )

  useEffect(() => {
    const onSubmitted = (event: Event) => {
      const detail = (event as CustomEvent).detail as { leadSource?: string } | undefined
      if (detail?.leadSource !== 'ai_chatbot') return
      trackChatEvent('enquiry_submitted', { conversationId, productId: currentProduct?.id })
      trackChatEvent('lead_generated', { conversationId, productId: currentProduct?.id })
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          parts: [
            {
              type: 'text',
              text: 'Your enquiry has been submitted successfully. Our team will get back to you soon.',
            },
          ],
        },
      ])
    }
    window.addEventListener('enquiry:submitted', onSubmitted)
    return () => window.removeEventListener('enquiry:submitted', onSubmitted)
  }, [conversationId, currentProduct?.id, setMessages])

  const submitText = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || isGenerating) return
      if (!hasStarted) {
        setHasStarted(true)
        trackChatEvent('chat_started', { conversationId })
      }
      trackChatEvent('message_sent', { conversationId, productId: currentProduct?.id })
      setInput('')
      await sendMessage({ text: trimmed })
    },
    [conversationId, currentProduct?.id, hasStarted, isGenerating, sendMessage]
  )

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    void submitText(input)
  }

  const handleComposerKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submitText(input)
    }
  }

  const latestUi = useMemo(() => {
    const latest = [...messages].reverse().find((message) => message.role === 'assistant')
    return latest ? chatUiFromMessage(latest) : undefined
  }, [messages])

  const cardMessageIds = useMemo(() => {
    const ids = new Set<string>()
    let lastKey = ''
    const lastMessage = messages[messages.length - 1]
    const withholdLatest = isGenerating && lastMessage?.role === 'assistant'

    for (const message of messages) {
      if (message.role !== 'assistant') continue
      const ui = chatUiFromMessage(message)
      if (!ui?.showCards || ui.products.length === 0) continue
      const key = productSetKey(ui.products)
      if (key === lastKey) continue
      if (withholdLatest && message.id === lastMessage.id) continue
      lastKey = key
      ids.add(message.id)
    }
    return ids
  }, [isGenerating, messages])

  const conversationStarted = hasStarted || messages.length > 0

  return (
    <section
      className="flex h-full w-full flex-col overflow-hidden rounded-none bg-white shadow-2xl sm:h-[640px] sm:max-h-[calc(100dvh-7rem)] sm:w-[400px] sm:rounded-2xl sm:border sm:border-slate-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chat-panel-title"
      style={{ contain: 'layout' }}
    >
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-charcoal px-4 text-white">
        <div className="min-w-0">
          <h2 id="chat-panel-title" className="text-sm font-semibold">
            Product Assistant
          </h2>
          <p className="truncate text-xs text-white/70">
            {currentProduct ? `Talking about ${currentProduct.name}` : "Vivek's Creation"}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent text-white transition-colors hover:bg-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="Close chat"
        >
          <X className="h-4 w-4" strokeWidth={2.5} aria-hidden />
        </button>
      </header>

      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="chat-scroll min-h-0 flex-1 space-y-3 overflow-y-scroll bg-beige-light px-3 py-4"
        aria-live="polite"
      >
        <div className="chat-reveal max-w-[85%] rounded-2xl rounded-tl-md bg-white px-3 py-2 text-sm text-charcoal shadow-sm">
          {WELCOME}
        </div>
        {!conversationStarted ? (
          <div className="flex flex-wrap gap-2">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  if (action.label === 'Talk to Sales') {
                    openEnquiry(undefined, 'contact_sales')
                    return
                  }
                  void submitText(action.text)
                }}
                className="min-h-10 rounded-full border border-slate-300 bg-white px-3 text-xs font-medium text-charcoal transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {action.label}
              </button>
            ))}
          </div>
        ) : null}

        {messages.map((message) => {
          const ui = chatUiFromMessage(message)
          const text = textFromMessage(message)
          const isUser = message.role === 'user'
          const showCards = !isUser && cardMessageIds.has(message.id)
          return (
            <div key={message.id} className={`flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}>
              {text ? (
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed shadow-sm ${
                    isUser
                      ? 'rounded-tr-md bg-accent text-white'
                      : 'rounded-tl-md bg-white text-charcoal'
                  }`}
                >
                  {text}
                </div>
              ) : null}
              {showCards && ui ? (
                <div className="grid w-full gap-2">
                  {ui.products.map((product) => (
                    <ChatProductCard
                      key={product.id}
                      product={product}
                      onView={(item) =>
                        trackChatEvent('product_viewed', {
                          conversationId,
                          productId: item.id,
                        })
                      }
                      onEnquire={(item) => {
                        setCurrentProduct(item)
                        openEnquiry(item)
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}

        {status === 'submitted' ? (
          <div className="flex h-6 items-center gap-1 px-1 text-slate-500" role="status">
            <span className="sr-only">Assistant is typing</span>
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            <span className="h-2 w-2 rounded-full bg-slate-400" />
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
            <p>{FALLBACK}</p>
            <button
              type="button"
              onClick={() => {
                clearError()
                openEnquiry(undefined, 'open_enquiry')
              }}
              className="mt-2 min-h-10 rounded-[6px] bg-accent px-3 text-xs font-medium text-white"
            >
              Open Enquiry Form
            </button>
          </div>
        ) : null}

        {!isGenerating && latestUi?.suggestions.length ? (
          <div className="flex min-h-10 flex-wrap gap-2">
            {latestUi.suggestions.slice(0, 3).map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  if (/enquire|talk to sales|request a quote/i.test(suggestion)) {
                    openEnquiry(currentProduct ?? undefined)
                    return
                  }
                  void submitText(suggestion)
                }}
                className="min-h-10 rounded-full border border-slate-300 bg-white px-3 text-xs font-medium text-charcoal transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}

        {!isGenerating && latestUi?.actions.length ? (
          <div className="flex flex-wrap gap-2">
            {latestUi.actions.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => openEnquiry(currentProduct ?? undefined, action)}
                className="min-h-10 rounded-[6px] bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {action === 'request_quote'
                  ? 'Request a Quote'
                  : action === 'contact_sales'
                    ? 'Talk to Sales'
                    : 'Enquire Now'}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <label htmlFor="chat-composer" className="sr-only">
          Message
        </label>
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            id="chat-composer"
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value.slice(0, 2000))}
            onKeyDown={handleComposerKey}
            placeholder="Ask about a product..."
            className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-charcoal placeholder:text-slate-400 focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent"
          />
          {isGenerating ? (
            <button
              type="button"
              onClick={() => stop()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] border border-slate-300 text-charcoal hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label="Stop generating"
            >
              <Square className="h-4 w-4" aria-hidden />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] bg-accent text-white transition-colors hover:bg-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
              aria-label="Send message"
            >
              <Send className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Enquiries are sent to our team and handled under our{' '}
          <a href="/privacy" className="underline hover:text-charcoal">
            Privacy Policy
          </a>
          .
        </p>
      </form>
    </section>
  )
}