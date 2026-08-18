'use client'

import { EnquiryModalProvider } from '@/components/contact/enquiry-modal-context'
import { Chatbot } from '@/components/chat/chatbot'

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <EnquiryModalProvider>
      {children}
      <Chatbot />
    </EnquiryModalProvider>
  )
}