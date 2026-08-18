import { PRODUCT_CATEGORIES, getSubcategoryGroups } from '@/lib/products-data'
import type { CatalogProduct, ProductCardData } from './types'

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)))
}

export function getCatalog(): CatalogProduct[] {
  return PRODUCT_CATEGORIES.map((category) => {
    const groups = getSubcategoryGroups(category)
    const variants = unique(groups.flatMap((group) => group.items.map((item) => item.label)))
    const specLines = category.specs
      ? Object.entries(category.specs).flatMap(([key, values]) =>
          values.map((value) => `${key} ${value}`)
        )
      : []
    const subcategoryLines =
      category.subcategories?.flatMap((sub) => [sub.name, ...(sub.items ?? [])]) ?? []

    return {
      id: category.id,
      name: category.name,
      slug: category.slug,
      url: `/products/${category.slug}`,
      image: category.image,
      category: category.name,
      variants,
      specs: category.specs ?? {},
      searchText: [category.id, category.name, category.slug, ...specLines, ...subcategoryLines]
        .join(' ')
        .toLowerCase(),
    }
  })
}

export function getCatalogProductById(id: string): CatalogProduct | undefined {
  return getCatalog().find((product) => product.id === id || product.slug === id)
}

export function toProductCard(product: CatalogProduct): ProductCardData {
  const specHighlight = Object.entries(product.specs)
    .slice(0, 2)
    .map(([key, values]) => `${key}: ${values.slice(0, 3).join(', ')}`)
    .join(' · ')

  const variantPreview = product.variants.slice(0, 4).join(', ')
  const shortDescription = variantPreview
    ? `Options include ${variantPreview}.`
    : `${product.name} from Vivek's Creation.`

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    url: product.url,
    image: product.image,
    shortDescription,
    specHighlight: specHighlight || undefined,
  }
}

export function formatProductContext(product: CatalogProduct): string {
  const specBlock = Object.entries(product.specs)
    .map(([key, values]) => `${key}: ${values.join(', ')}`)
    .join('\n')
  const variantBlock = product.variants.length > 0 ? product.variants.join(', ') : 'Not listed'

  return `PRODUCT CONTEXT

Product ID:
${product.id}

Product:
${product.name}

Category:
${product.category}

Product URL:
${product.url}

Variants / options (from catalogue):
${variantBlock}

Specifications:
${specBlock || 'Not listed'}

Pricing:
Not published on the website.

Availability:
Not published on the website.

Description:
Not published as a long-form product description. Only the catalogue fields above are authoritative.`
}