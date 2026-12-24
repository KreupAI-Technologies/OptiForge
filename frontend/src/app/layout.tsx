import type { Metadata, Viewport } from 'next'
// The typeface ships with the app, so neither the build nor an on-premises
// install has to reach Google Fonts.
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-sans/700.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './globals.css'
import { ToastBridge } from '@/components/ToastBridge'
import { ToastProvider } from '@/components/ui/toast'
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration'
import { AuthProvider } from '@/context/AuthContext'
import { NotificationProvider } from '@/context/NotificationContext'
import { UserPreferenceProvider } from '@/contexts/UserPreferenceContext'

// OptiForge is an authenticated, tenant-specific ERP: every route is user/tenant
// scoped and gated behind AuthProvider, so static prerendering has no value and
// only breaks the build (client pages evaluating live/mock data at export time).
// Forcing dynamic rendering at the root cascades to all routes.
export const dynamic = 'force-dynamic'

// Sets the user's palette before the first paint, so the page never flashes
// the default colours. Same key as APPEARANCE_STORAGE_KEY.
const paletteScript = `try{var a=JSON.parse(localStorage.getItem('optiforge-appearance')||'{}');var d=document.documentElement.dataset;if(a.palette&&a.palette!=='company')d.palette=a.palette;d.density=a.density||'compact'}catch(e){}`

export const metadata: Metadata = {
  title: 'OptiForge ERP',
  description: 'Manufacturing ERP System for Kitchen and Furniture Manufacturing',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'OptiForge',
  },
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: 'website',
    siteName: 'OptiForge ERP',
    title: 'OptiForge - Manufacturing ERP',
    description: 'Complete Manufacturing ERP System',
  },
}

export const viewport: Viewport = {
  themeColor: '#091747',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: paletteScript }} />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-sans antialiased">
        <AuthProvider>
          <UserPreferenceProvider>
            <NotificationProvider>
              <ToastProvider>
                <ToastBridge />
                {children}
              </ToastProvider>
              <ServiceWorkerRegistration />
            </NotificationProvider>
          </UserPreferenceProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
