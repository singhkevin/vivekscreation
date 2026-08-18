'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { ProductCardData } from '@/lib/chat/types'

type ChatProductCardProps = {
  product: ProductCardData
  onView?: (product: ProductCardData) => void
  onEnquire?: (product: ProductCardData) => void
}

export function ChatProductCard({ product, onView, onEnquire }: ChatProductCardProps) {
  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="relative aspect-[16/9] w-full bg-slate-100">
        {product.image ? (
          <Image
            src={product.image}
            alt={product.name}
            fill
            sizes="320px"
            className="object-cover"
          />
        ) : null}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-semibold text-charcoal">{product.name}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">{product.shortDescription}</p>
        {product.specHighlight ? (
          <p className="mt-1 text-xs text-slate-500">{product.specHighlight}</p>
        ) : null}
        <div className="mt-3 flex gap-2">
          <Link
            href={product.url}
            onClick={() => onView?.(product)}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-[6px] border border-slate-300 px-3 text-xs font-medium text-charcoal transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            View Product
          </Link>
          <button
            type="button"
            onClick={() => onEnquire?.(product)}
            className="inline-flex min-h-10 flex-1 items-center justify-center rounded-[6px] bg-accent px-3 text-xs font-medium text-white transition-colors hover:bg-accent-dark focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Enquire Now
          </button>
        </div>
      </div>
    </article>
  )
}