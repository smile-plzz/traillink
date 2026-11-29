'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React from 'react';
import { AuthModal } from '../auth/AuthModal';
import { useAuth } from '../auth/AuthProvider';
import { isActiveAdmin } from '../auth/rbac';
import { LanguageSwitcher, useI18n } from '../i18n';
import { useOffline } from '../offline/OfflineProvider';
import { Button, TierBadge } from './ui';

export function AppShell({ children }: { children: React.ReactNode }): React.JSX.Element {
  const pathname = usePathname();
  const { t } = useI18n();
  const { principal, openAuthModal, signOut } = useAuth();
  const { isOnline, queue, packs } = useOffline();

  const pendingQueueCount = queue.filter((q) => q.status !== 'synced').length;
  const showAdmin = isActiveAdmin(principal) || principal.verification_tier === 'L4';
  const showProvider = principal.role === 'provider' || isActiveAdmin(principal);

  const navItems = [
    { href: '/explore', label: t('nav.explore'), testId: 'nav-explore' },
    { href: '/map', label: t('nav.map'), testId: 'nav-map' },
    { href: '/contribute', label: t('nav.contribute'), testId: 'nav-contribute' },
    {
      href: '/offline',
      label: `${t('nav.offline_saved')}${packs.length > 0 ? ` (${packs.length})` : ''}`,
      testId: 'nav-offline',
    },
    ...(showProvider
      ? [{ href: '/provider', label: t('common.roles.provider'), testId: 'nav-provider' }]
      : []),
    ...(showAdmin
      ? [{ href: '/admin', label: t('nav.admin_moderation'), testId: 'nav-admin' }]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-emerald-900 focus:px-4 focus:py-2 focus:text-white"
      >
        {t('nav.skip_to_content')}
      </a>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex min-h-[44px] items-center gap-2 text-lg font-extrabold tracking-tight text-emerald-900"
            >
              <span aria-hidden="true">⛰️</span>
              <span>{t('common.app.name')}</span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active =
                  pathname === item.href || (item.href === '/explore' && pathname === '/');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-testid={item.testId}
                    className={`inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 text-sm font-semibold transition ${
                      active
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span
                role="status"
                data-testid="offline-status-pill"
                className="rounded-full border border-amber-400 bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950"
              >
                {t('nav.offline_indicator_pill')}
              </span>
            )}

            {pendingQueueCount > 0 && (
              <Link
                href="/offline"
                data-testid="pending-sync-pill"
                className="rounded-full border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900"
              >
                {t('nav.queue_badge_count')}: {pendingQueueCount}
              </Link>
            )}

            <LanguageSwitcher />

            {principal.is_authenticated ? (
              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 sm:flex">
                  <span className="text-xs font-semibold text-slate-800">
                    {principal.display_name}
                  </span>
                  <TierBadge tier={principal.verification_tier} />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void signOut()}
                  data-testid="sign-out-button"
                  className="text-xs"
                >
                  {t('nav.sign_out')}
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="primary"
                onClick={() => openAuthModal()}
                data-testid="sign-in-button"
                className="text-xs"
              >
                {t('nav.sign_in')}
              </Button>
            )}
          </div>
        </div>

        {/* Mobile bottom-friendly quick nav */}
        <nav
          aria-label="Mobile Navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5 md:hidden"
        >
          {navItems.map((item) => {
            const active = pathname === item.href || (item.href === '/explore' && pathname === '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[40px] shrink-0 items-center rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  active ? 'bg-emerald-50 text-emerald-900' : 'text-slate-700'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-xs text-slate-600">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4">
          <p className="font-semibold text-slate-800">{t('common.app.name')} — Bandarban</p>
          <p>{t('common.trust.route_not_permission')}</p>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
