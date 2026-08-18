import { createOpenAI } from '@ai-sdk/openai'
import {
  convertToModelMessages,
  createGateway,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from 'ai'
import { retrieveProducts } from '@/lib/chat/retrieve'
import { actionsForIntent, classifyIntent, suggestionsForIntent } from '@/lib/chat/intent'
import { toProductCard } from '@/lib/chat/catalog'
import { buildSystemPrompt } from '@/lib/chat/system-prompt'
import { checkRateLimit } from '@/lib/chat/rate-limit'
import {
  clampHistory,
  isConversationId,
  sameIdSet,
  sanitizeIdList,
  sanitizeText,
} from '@/lib/chat/validate'
import type { ChatUiPayload } from '@/lib/chat/types'

export const maxDuration = 30

const FALLBACK_TEXT =
  "Sorry, I'm having trouble responding right now. You can still use our enquiry form and our team will be happy to help."

type ChatRequestBody = {
  messages?: UIMessage[]
  conversationId?: string
  currentProductId?: string
  lastShownProductIds?: string[]
}

function clientKey(request: Request, conversationId?: string): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded?.split(',')[0]?.trim() || 'unknown'
  return `${ip}:${conversationId || 'anon'}`
}

function getApiKey(): string | undefined {
  return process.env.OPENAI_API_KEY || process.env.AI_API_KEY || process.env.AI_GATEWAY_API_KEY
}

function getAiModel() {
  const apiKey = getApiKey()
  if (!apiKey) {
    throw new Error('AI_API_KEY is not configured')
  }

  const configuredModel = process.env.AI_MODEL

  if (apiKey.startsWith('sk-')) {
    const openai = createOpenAI({ apiKey })
    const modelId = (configuredModel || 'gpt-4.1-mini').replace(/^openai\//, '')
    return openai(modelId)
  }

  const gateway = createGateway({ apiKey })
  return gateway(configuredModel || 'google/gemini-3.7-flash')
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin')
    const host = request.headers.get('host')
    if (origin && host) {
      const originHost = new URL(origin).host
      if (originHost !== host) {
        return Response.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    const body = (await request.json()) as ChatRequestBody
    const conversationId = isConversationId(body.conversationId)
      ? body.conversationId
      : undefined
    const currentProductId = sanitizeText(body.currentProductId, 80) || undefined
    const lastShownProductIds = sanitizeIdList(body.lastShownProductIds)

    const limited = checkRateLimit(clientKey(request, conversationId))
    if (!limited.ok) {
      return Response.json(
        { error: 'Too many requests. Please try again shortly.' },
        {
          status: 429,
          headers: { 'Retry-After': String(limited.retryAfterSec) },
        }
      )
    }

    const messages = clampHistory(Array.isArray(body.messages) ? body.messages : [])
    if (messages.length === 0) {
      return Response.json({ error: 'Message is required' }, { status: 400 })
    }

    const lastUser = [...messages].reverse().find((message) => message.role === 'user')
    const lastText =
      lastUser?.parts
        ?.filter((part) => part.type === 'text')
        .map((part) => ('text' in part ? part.text : ''))
        .join(' ') ?? ''
    const query = sanitizeText(lastText)

    if (!query) {
      return Response.json({ error: 'Message is required' }, { status: 400 })
    }
    if (query.length > 2000) {
      return Response.json({ error: 'Message is too long' }, { status: 400 })
    }

    const intentHint = classifyIntent(query)
    const retrieval = retrieveProducts(query, {
      currentProductId,
      limit: intentHint === 'product_comparison' ? 2 : 3,
    })
    const products = retrieval.products
    const primary = products[0]
    const intent =
      retrieval.explicitMatch && intentHint === 'general_question'
        ? products.length > 1
          ? 'product_search'
          : 'product_information'
        : intentHint
    const retrievedIds = products.map((product) => product.id)
    const showCards =
      retrieval.explicitMatch &&
      products.length > 0 &&
      !sameIdSet(retrievedIds, lastShownProductIds) &&
      (intent === 'product_information' ||
        intent === 'product_search' ||
        intent === 'product_recommendation' ||
        intent === 'product_comparison')
    const ui: ChatUiPayload = {
      intent,
      products: showCards ? products.map(toProductCard) : [],
      suggestions: suggestionsForIntent(intent, primary?.name),
      actions: actionsForIntent(intent),
      showCards,
    }

    if (!getApiKey()) {
      return Response.json({ error: FALLBACK_TEXT }, { status: 503 })
    }

    const stream = createUIMessageStream({
      originalMessages: messages,
      onError: () => FALLBACK_TEXT,
      execute: async ({ writer }) => {
        writer.write({
          type: 'data-chatUi',
          data: ui,
        })

        const result = streamText({
          model: getAiModel(),
          system: buildSystemPrompt({
            intent,
            products,
            currentProductId: retrieval.explicitMatch
              ? primary?.id
              : currentProductId || primary?.id,
          }),
          messages: await convertToModelMessages(messages),
        })

        writer.merge(
          toUIMessageStream({
            stream: result.stream,
            originalMessages: messages,
            onError: () => FALLBACK_TEXT,
          })
        )
      },
    })

    return createUIMessageStreamResponse({ stream })
  } catch (error) {
    console.error('Chat API error')
    if (error instanceof Error && error.message === 'AI_API_KEY is not configured') {
      return Response.json(
        { error: FALLBACK_TEXT },
        { status: 503 }
      )
    }
    return Response.json({ error: FALLBACK_TEXT }, { status: 500 })
  }
}