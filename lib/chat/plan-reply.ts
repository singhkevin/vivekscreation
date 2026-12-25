import { toProductCard } from './catalog'
import { actionsForIntent, classifyIntent, suggestionsForIntent } from './intent'
import { retrieveProducts } from './retrieve'
import type { ChatIntent, ChatUiPayload } from './types'
import { sameIdSet, sanitizeText } from './validate'

export type ReplyPlan = {
  intent: ChatIntent
  productIds: string[]
  currentProductId?: string
  ui: ChatUiPayload
}

/** Works out which catalogue products and buttons go with the visitor's message. */
export function planReply(
  message: string,
  options: { currentProductId?: string; lastShownProductIds: string[] }
): ReplyPlan {
  const query = sanitizeText(message)
  const { currentProductId, lastShownProductIds } = options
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
  const productIds = products.map((product) => product.id)
  const showCards =
    retrieval.explicitMatch &&
    products.length > 0 &&
    !sameIdSet(productIds, lastShownProductIds) &&
    (intent === 'product_information' ||
      intent === 'product_search' ||
      intent === 'product_recommendation' ||
      intent === 'product_comparison')

  return {
    intent,
    productIds,
    currentProductId: retrieval.explicitMatch ? primary?.id : currentProductId || primary?.id,
    ui: {
      intent,
      products: showCards ? products.map(toProductCard) : [],
      suggestions: suggestionsForIntent(intent, primary?.name),
      actions: actionsForIntent(intent),
      showCards,
    },
  }
}
