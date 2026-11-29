import type { Metadata, Viewport } from 'next'
import './globals.css'
import './os.css'
import Providers from '@/components/Providers'
import { ToastViewport } from '@/components/Toast'
import SWRegister from '@/components/SWRegister'

export const metadata: Metadata = {
  title: 'Calisthenics Athlete OS',
  description: 'Build strength. Master control. Become an athlete.',
  applicationName: 'Athlete OS',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Athlete OS' },
  formatDetection: { telephone: false },
  icons: { icon: '/icon.svg', shortcut: '/icon.svg', apple: '/icon.svg' },
}

export const viewport: Viewport = {
  themeColor: '#090a0b',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Providers>{children}</Providers>
        <ToastViewport />
        <SWRegister />
      </body>
    </html>
  )
}
