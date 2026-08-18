export const CHAT_INTENTS = [
  'product_information',
  'product_search',
  'product_recommendation',
  'product_comparison',
  'pricing_question',
  'availability_question',
  'technical_question',
  'enquiry_request',
  'lead_capture',
  'general_question',
  'unsupported_question',
] as const

export type ChatIntent = (typeof CHAT_INTENTS)[number]

export type ChatAction = 'request_quote' | 'contact_sales' | 'open_enquiry'

export type CatalogProduct = {
  id: string
  name: string
  slug: string
  url: string
  image?: string
  category: string
  variants: string[]
  specs: Record<string, string[]>
  searchText: string
}

export type ProductCardData = {
  id: string
  name: string
  slug: string
  url: string
  image?: string
  shortDescription: string
  specHighlight?: string
}

export type ChatUiPayload = {
  intent: ChatIntent
  products: ProductCardData[]
  suggestions: string[]
  actions: ChatAction[]
  showCards: boolean
}

export type LeadContext = {
  productId?: string
  productName?: string
  requirement?: string
  quantity?: string
  location?: string
}