import { formatProductContext, getCatalog } from '@/lib/chat/catalog'
import { NO_PRODUCTS_CONTEXT, SYSTEM_PROMPT_TEMPLATE } from '@/lib/chat/system-prompt'
import { CHAT_INTENTS } from '@/lib/chat/types'

export const dynamic = 'force-static'

// Written to out/api/chat-context.json at build time and read by chat.php on the server.
// .htaccess keeps visitors from opening it.
export function GET() {
  return Response.json({
    template: SYSTEM_PROMPT_TEMPLATE,
    noProducts: NO_PRODUCTS_CONTEXT,
    intents: CHAT_INTENTS,
    products: Object.fromEntries(
      getCatalog().map((product) => [product.id, formatProductContext(product)])
    ),
  })
}
