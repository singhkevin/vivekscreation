import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'

const MAX_FIELD = 2000

function asString(value: unknown, max = 200): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\u0000/g, '').trim().slice(0, max)
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const name = asString(body.name, 120)
    const companyName = asString(body.companyName, 160)
    const category = asString(body.category, 120)
    const phone = asString(body.phone, 40)
    const email = asString(body.email, 160)
    const message = asString(body.message, MAX_FIELD)
    const leadSource = asString(body.leadSource, 40)
    const conversationId = asString(body.conversationId, 80)
    const conversationSummary = asString(body.conversationSummary, MAX_FIELD)
    const productId = asString(body.productId, 80)
    const productName = asString(body.productName, 160)

    if (!name || !phone || !email || !message) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const isChatbotLead = leadSource === 'ai_chatbot'
    const formName = isChatbotLead ? 'AI Chatbot' : 'Inquiry Form'

    // 1. Google Sheets Promise
    const googleSheetPromise = (async () => {
      const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL
      if (!scriptUrl) {
        throw new Error('GOOGLE_APPS_SCRIPT_URL not configured')
      }

      const payload = {
        name,
        company: companyName || '',
        requirement: category || productName || '',
        phone,
        email,
        message,
        formName,
        sourceWebsite: "Vivek's Creation",
        pageUrl: request.headers.get('referer') || 'Contact Page',
        leadSource: leadSource || 'website_form',
        conversationId,
        conversationSummary,
        productId,
        productName,
      }

      const response = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        throw new Error(`Google Apps Script failed with status: ${response.status}`)
      }

      const result = await response.json()
      if (!result.success) {
        throw new Error(result.error || 'Unknown Google Apps Script error')
      }
    })()

    // 2. Email Promise
    const emailPromise = (async () => {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.hostinger.com',
        port: Number(process.env.SMTP_PORT) || 465,
        secure: true,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });

      const mailOptions = {
        from: `"Vivek's Creation" <${process.env.SMTP_USER}>`,
        replyTo: `"${name}" <${email}>`,
        to: 'vivek@vivekscreation.com',
        subject: isChatbotLead ? `New Chatbot Lead: ${name}` : `New Lead: ${name}`,
        text: `
Name: ${name}
Email: ${email}
Phone: ${phone}
Company: ${companyName || 'N/A'}
Category: ${category || 'N/A'}
Product: ${productName || 'N/A'}
Product ID: ${productId || 'N/A'}
Lead source: ${leadSource || 'website_form'}
Conversation ID: ${conversationId || 'N/A'}
Message: ${message}

Conversation summary:
${conversationSummary || 'N/A'}
`,
      };

      await transporter.sendMail(mailOptions);
    })()

    // 3. Execute both independently
    const [sheetResult, emailResult] = await Promise.allSettled([
      googleSheetPromise,
      emailPromise
    ])

    if (sheetResult.status === 'rejected') {
      console.error('Google Sheets submission failed:', sheetResult.reason)
    }

    if (emailResult.status === 'rejected') {
      console.error('Email sending failed:', emailResult.reason)
    }

    if (sheetResult.status === 'rejected' && emailResult.status === 'rejected') {
      // If both failed, we throw to the outer catch to return a 500 error
      throw new Error('Both Google Sheets and Email submissions failed.')
    }

    // Return success if at least one operation succeeded
    return NextResponse.json({ success: true })
  } catch (err: unknown) {
    console.error('Contact form submission error:', err)
    return NextResponse.json(
      { error: 'Server error' },
      { status: 500 }
    )
  }
}