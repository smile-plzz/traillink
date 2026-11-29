import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import React from 'react';
import './globals.css';
import { AuthProvider } from '../auth/AuthProvider';
import { AppShell } from '../components/AppShell';
import { I18nProvider, LOCALE_COOKIE, type Locale } from '../i18n';
import { OfflineProvider } from '../offline/OfflineProvider';

export const metadata: Metadata = {
  title: 'TrailLink — Bandarban Trekking Intelligence',
  description:
    'Bilingual (Bangla & English) offline-capable trekking intelligence, L4 access notices, routes, and para availability for Bandarban.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0f5132',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.JSX.Element> {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const initialLocale: Locale = cookieLocale === 'bn' ? 'bn' : 'en';

  return (
    <html lang={initialLocale} dir="ltr">
      <body className="min-h-screen bg-[var(--tl-bg-canvas,#f8faf9)] text-[var(--tl-text-primary,#0f172a)] antialiased">
        <I18nProvider initialLocale={initialLocale}>
          <AuthProvider>
            <OfflineProvider>
              <AppShell>{children}</AppShell>
            </OfflineProvider>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
