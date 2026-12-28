import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'SmΔrt Streaming Studio',
  description: 'Professional browser-based streaming and recording studio',
  manifest: '/manifest.json',
  // Favicon will be set dynamically by smart-favicon.js
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#0a0a0a',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning style={{
      position: 'fixed',
      inset: 0,
      margin: 0,
      padding: 0,
      overflow: 'hidden',
    }}>
      <head>
        {/* Initial static favicon (will be replaced by animated version) */}
        <link rel="icon" type="image/svg+xml" href="/assets/favicon-animated-gradient.svg" />
      </head>
      <body suppressHydrationWarning style={{ 
        position: 'fixed',
        inset: 0,
        margin: 0, 
        padding: 0, 
        overflow: 'hidden',
      }}>
        {children}
        {/* Animated favicon script - cycles Blue → Purple → Fuchsia */}
        <Script src="/app/src/shared/smart-favicon.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}
