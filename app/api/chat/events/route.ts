import { checkRateLimit } from '@/lib/chat/rate-limit'
import { isConversationId, sanitizeText } from '@/lib/chat/validate'

const ALLOWED_EVENTS = new Set([
  'chat_opened',
  'chat_started',
  'message_sent',
  'product_identified',
  'product_viewed',
  'product_recommended',
  'enquiry_cta_clicked',
  'enquiry_started',
  'enquiry_submitted',
  'lead_generated',
  'chat_error',
])

export async function POST(request: Request) {
  try {
    const forwarded = request.headers.get('x-forwarded-for')
    const ip = forwarded?.split(',')[0]?.trim() || 'unknown'
    const limited = checkRateLimit(`events:${ip}`)
    if (!limited.ok) {
      return Response.json({ ok: false }, { status: 429 })
    }

    const body = (await request.json()) as Record<string, unknown>
    const event = sanitizeText(body.event, 40)
    if (!ALLOWED_EVENTS.has(event)) {
      return Response.json({ ok: false }, { status: 400 })
    }

    const payload = {
      event,
      conversationId: isConversationId(body.conversationId) ? body.conversationId : undefined,
      productId: sanitizeText(body.productId, 80) || undefined,
      timestamp: new Date().toISOString(),
    }

    console.info('[chat-analytics]', payload)
    return Response.json({ ok: true })
  } catch {
    return Response.json({ ok: false }, { status: 400 })
  }
}