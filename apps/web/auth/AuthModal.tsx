'use client';

import React, { useState } from 'react';
import { useI18n } from '../i18n';
import { Button, Modal } from '../components/ui';
import { useAuth } from './AuthProvider';

export function AuthModal(): React.JSX.Element | null {
  const { t } = useI18n();
  const { authModalOpen, authModalHint, closeAuthModal, refresh } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('TrailLink123!');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<'trekker' | 'organiser' | 'provider'>('trekker');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const body =
        mode === 'register'
          ? { email, password, display_name: displayName || email.split('@')[0], role }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        setError(json.error?.message ?? t('errors.http.422_validation_failed'));
        return;
      }
      await refresh();
      closeAuthModal();
    } catch {
      setError(t('errors.client.network_offline'));
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (demoEmail: string): Promise<void> => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: demoEmail, password: 'TrailLink123!' }),
      });
      if (res.ok) {
        await refresh();
        closeAuthModal();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      title={mode === 'register' ? t('auth.sign_up_title') : t('auth.sign_in_title')}
      onClose={closeAuthModal}
    >
      {authModalHint && (
        <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
          {authModalHint}
        </p>
      )}

      <div className="mb-4 flex gap-2">
        <Button
          type="button"
          variant={mode === 'register' ? 'primary' : 'secondary'}
          className="flex-1"
          onClick={() => setMode('register')}
        >
          {t('auth.sign_up_title')}
        </Button>
        <Button
          type="button"
          variant={mode === 'login' ? 'primary' : 'secondary'}
          className="flex-1"
          onClick={() => setMode('login')}
        >
          {t('nav.sign_in')}
        </Button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700">Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Arif Trekker"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            {t('auth.email_or_phone_label')}
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {mode === 'register' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('auth.role_selection.title')}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'trekker' | 'organiser' | 'provider')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="trekker">Trekker — {t('auth.role_selection.trekker_desc')}</option>
              <option value="organiser">
                Organiser — {t('auth.role_selection.organiser_desc')}
              </option>
              <option value="provider">Provider — {t('auth.role_selection.provider_desc')}</option>
            </select>
            <p className="mt-1 text-[11px] text-slate-600">{t('auth.otp_sent_note')}</p>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}

        <Button type="submit" disabled={submitting} className="w-full">
          {mode === 'register' ? t('auth.sign_up_title') : t('nav.sign_in')}
        </Button>
      </form>

      <div className="mt-4 border-t border-slate-200 pt-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          Seeded Local Demo Accounts
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="secondary"
            className="text-xs"
            onClick={() => void quickLogin('trekker@traillink.bd')}
          >
            L1 Trekker
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="text-xs"
            onClick={() => void quickLogin('host-baklai@traillink.bd')}
          >
            L3 Baklai Host
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="text-xs"
            onClick={() => void quickLogin('admin@traillink.bd')}
          >
            Admin Moderator
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="text-xs"
            onClick={() => void quickLogin('verifier@traillink.bd')}
          >
            L4 Notice Verifier
          </Button>
        </div>
      </div>
    </Modal>
  );
}
