import '@opensaas/stack-ui/styles'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { ThemeScript } from '@opensaas/stack-ui'
import React from 'react'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })

export const metadata: Metadata = {
  title: 'OpenSaas Blog Admin',
  description: 'Admin interface for blog management',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  )
}
