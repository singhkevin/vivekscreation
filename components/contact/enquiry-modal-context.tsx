'use client'

import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react'
import { EnquiryModal } from './enquiry-modal'

export type EnquiryPrefill = {
  category?: string
  subcategory?: string
  message?: string
  name?: string
  companyName?: string
  leadSource?: string
  conversationId?: string
  conversationSummary?: string
  productId?: string
  productName?: string
}

type EnquiryContextValue = {
  openEnquiryModal: (options?: EnquiryPrefill) => void
}

const EnquiryModalContext = createContext<EnquiryContextValue | null>(null)

export function EnquiryModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [prefill, setPrefill] = useState<EnquiryPrefill>({})
  const [formKey, setFormKey] = useState(0)

  const openEnquiryModal = useCallback((options?: EnquiryPrefill) => {
    const next: EnquiryPrefill = { ...(options ?? {}) }
    if (!next.message) {
      if (options?.category && options?.subcategory) {
        next.message = `Interested in: ${options.category} - ${options.subcategory}`
      } else if (options?.productName || options?.category) {
        next.message = `I am interested in ${options.productName || options.category} and would like more information.`
      }
    }
    setPrefill(next)
    setFormKey((key) => key + 1)
    setIsOpen(true)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('enquiry:started', {
          detail: { leadSource: next.leadSource, productId: next.productId },
        })
      )
    }
  }, [])

  const closeModal = useCallback(() => setIsOpen(false), [])

  const handleSuccess = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('enquiry:submitted', {
          detail: {
            leadSource: prefill.leadSource,
            productId: prefill.productId,
            conversationId: prefill.conversationId,
          },
        })
      )
    }
    setIsOpen(false)
  }, [prefill])

  return (
    <EnquiryModalContext.Provider value={{ openEnquiryModal }}>
      {children}
      <EnquiryModal
        key={formKey}
        isOpen={isOpen}
        onClose={closeModal}
        onSuccess={handleSuccess}
        prefill={prefill}
      />
    </EnquiryModalContext.Provider>
  )
}

export function useEnquiryModal(): EnquiryContextValue {
  const ctx = useContext(EnquiryModalContext)
  if (!ctx) {
    return {
      openEnquiryModal: () => {
        window.location.href = '/contact#inquiry-form'
      },
    }
  }
  return ctx
}