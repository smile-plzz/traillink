'use client';

import React, { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button, Modal } from '../components/ui';
import { useI18n } from '../i18n';
import { useOffline } from '../offline/OfflineProvider';

export function PostComposerModal({
  open,
  onClose,
  destinationId,
  destinationName,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  destinationId: string;
  destinationName: string;
  onCreated: () => void;
}): React.JSX.Element {
  const { locale, t } = useI18n();
  const { principal, openAuthModal } = useAuth();
  const { isOnline, queueDraft } = useOffline();

  const [category, setCategory] = useState<
    'trail_condition' | 'water_weather' | 'transport' | 'general_note' | 'sensitive_safety'
  >('trail_condition');
  const todayLocal = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const [observedAt, setObservedAt] = useState(todayLocal);
  const [language, setLanguage] = useState<'en' | 'bn'>(locale);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sensitiveFlag, setSensitiveFlag] = useState(false);
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [withheldAck, setWithheldAck] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file || mediaIds.length >= 3) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('destination_id', destinationId);
      const res = await fetch('/api/v1/media', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: fd,
      });
      const json = (await res.json()) as { id?: string; error?: { message: string } };
      if (!res.ok || !json.id) {
        setError(json.error?.message ?? t('errors.client.unsupported_mime_type'));
        return;
      }
      setMediaIds((prev) => [...prev, json.id!]);
    } catch {
      setError(t('errors.client.network_offline'));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!principal.is_authenticated) {
      openAuthModal(t('destination.gates.l1_required_for_post'));
      return;
    }

    setError(null);
    setSubmitting(true);
    const idempotencyKey = crypto.randomUUID();
    const observedIso =
      observedAt >= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' })
        ? new Date().toISOString()
        : `${observedAt}T12:00:00.000Z`;
    const payload = {
      destination_id: destinationId,
      category,
      title: title.trim() || null,
      body: body.trim(),
      language,
      observed_at: observedIso,
      sensitivity_flagged_by_user: sensitiveFlag,
      media_ids: mediaIds,
      idempotency_key: idempotencyKey,
    };

    try {
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        await queueDraft({
          idempotency_key: idempotencyKey,
          operation_type: 'post_create',
          label: `Report: ${destinationName}`,
          payload,
        });
        setBody('');
        setTitle('');
        onCreated();
        onClose();
        return;
      }

      const res = await fetch('/api/v1/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        moderation_status?: string;
        message?: string;
        error?: { message: string };
      };
      if (!res.ok) {
        setError(json.error?.message ?? t('errors.http.422_validation_failed'));
        return;
      }

      if (res.status === 202 || json.moderation_status === 'withheld_review') {
        setWithheldAck(json.message ?? t('posts.withheld.author_confirmation_body'));
        onCreated();
        return;
      }

      setBody('');
      setTitle('');
      setMediaIds([]);
      onCreated();
      onClose();
    } catch {
      await queueDraft({
        idempotency_key: idempotencyKey,
        operation_type: 'post_create',
        label: `Report: ${destinationName}`,
        payload,
      });
      onCreated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} title={`${t('posts.compose_cta')} — ${destinationName}`} onClose={onClose}>
      {withheldAck ? (
        <div className="space-y-4" data-testid="withheld-review-confirmation">
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="text-sm font-bold text-amber-950">
              {t('posts.withheld.author_confirmation_title')}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">{withheldAck}</p>
          </div>
          <Button
            type="button"
            onClick={() => {
              setWithheldAck(null);
              setBody('');
              setTitle('');
              onClose();
            }}
            className="w-full"
          >
            {t('common.actions.close')}
          </Button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div
            role="note"
            data-testid="security-prohibition-banner"
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
          >
            {t('posts.form.security_prohibition_banner')}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('posts.form.category_label')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="trail_condition">{t('posts.categories.trail_condition')}</option>
                <option value="water_weather">{t('posts.categories.water_weather')}</option>
                <option value="transport">{t('posts.categories.transport')}</option>
                <option value="general_note">{t('posts.categories.general_note')}</option>
                <option value="sensitive_safety">{t('posts.categories.sensitive_safety')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('posts.form.observed_at_label')}
              </label>
              <input
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={observedAt}
                onChange={(e) => setObservedAt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Title (optional)</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                {t('posts.form.language_label')}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'bn')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('posts.form.body_label')}
            </label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t('posts.form.body_placeholder')}
              data-testid="post-body-input"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              {t('posts.form.photo_label')}
            </label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading || mediaIds.length >= 3}
              onChange={(e) => void handleFileChange(e)}
              className="mt-1 block w-full text-xs text-slate-600"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              {t('posts.form.photo_exif_privacy_note')} ({mediaIds.length}/3 uploaded)
            </p>
          </div>

          <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-800">
            <input
              type="checkbox"
              checked={sensitiveFlag}
              onChange={(e) => setSensitiveFlag(e.target.checked)}
              className="mt-0.5"
            />
            <span>{t('posts.form.sensitive_checkbox_label')}</span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={submitting} data-testid="submit-post-button">
              {isOnline ? t('posts.form.submit') : t('posts.form.save_offline_draft')}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
