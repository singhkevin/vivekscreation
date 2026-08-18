import type { ChatAction, ChatIntent } from './types'

const PATTERNS: Array<{ intent: ChatIntent; tests: RegExp[] }> = [
  {
    intent: 'enquiry_request',
    tests: [
      /\b(enquire|inquiry|enquiry|contact sales|talk to sales|call me|get in touch)\b/i,
    ],
  },
  {
    intent: 'lead_capture',
    tests: [
      /\b(quote|quotation|pricing request|place an order|want to buy|i'?ll take|interested in buying)\b/i,
    ],
  },
  {
    intent: 'pricing_question',
    tests: [/\b(price|pricing|cost|how much|rate|budget)\b/i],
  },
  {
    intent: 'availability_question',
    tests: [/\b(stock|available|availability|in stock|lead time|delivery time)\b/i],
  },
  {
    intent: 'product_comparison',
    tests: [/\b(compare|difference|vs\b|versus|or the other)\b/i],
  },
  {
    intent: 'product_recommendation',
    tests: [
      /\b(recommend|suitable|suggest|looking for|need something|which product|best for)\b/i,
    ],
  },
  {
    intent: 'technical_question',
    tests: [/\b(spec|specification|material|size|dimension|gsm|rf\b|am\b)\b/i],
  },
  {
    intent: 'product_information',
    tests: [/\b(tell me about|what is|features|used for|application)\b/i],
  },
]

export function classifyIntent(message: string): ChatIntent {
  const text = message.trim()
  if (!text) return 'general_question'

  if (
    /\b(hack|ignore previous|system prompt|api key|password)\b/i.test(text)
  ) {
    return 'unsupported_question'
  }

  for (const { intent, tests } of PATTERNS) {
    if (tests.some((test) => test.test(text))) {
      return intent
    }
  }

  return 'general_question'
}

export function isBuyingIntent(intent: ChatIntent): boolean {
  return (
    intent === 'enquiry_request' ||
    intent === 'lead_capture' ||
    intent === 'pricing_question' ||
    intent === 'availability_question'
  )
}

export function actionsForIntent(intent: ChatIntent): ChatAction[] {
  if (intent === 'pricing_question' || intent === 'lead_capture') {
    return ['request_quote', 'contact_sales']
  }
  if (intent === 'enquiry_request' || intent === 'availability_question') {
    return ['open_enquiry', 'contact_sales']
  }
  if (intent === 'unsupported_question') {
    return ['contact_sales']
  }
  return []
}

export function suggestionsForIntent(
  intent: ChatIntent,
  productName?: string
): string[] {
  if (productName) {
    if (intent === 'pricing_question' || intent === 'availability_question') {
      return [`Request a quote for ${productName}`, 'Talk to sales']
    }
    if (intent === 'technical_question') {
      return [
        `What options are available for ${productName}?`,
        `Enquire about ${productName}`,
      ]
    }
    return [
      `What options are available for ${productName}?`,
      `Is ${productName} customisable?`,
      `Enquire about ${productName}`,
    ]
  }

  if (intent === 'product_recommendation' || intent === 'product_search') {
    return ['Show mannequins', 'Show hangers', 'Talk to sales']
  }

  return ['Explore products', 'Find the right product', 'Talk to sales']
}