'use client';

import React, { useState } from 'react';
import { Button, Modal } from '../components/ui';
import { useI18n } from '../i18n';

export function FlagPostModal({
  open,
  postId,
  onClose,
  onFlagged,
}: {
  open: boolean;
  postId: string | null;
  onClose: () => void;
  onFlagged: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [reason, setReason] = useState<
    'inaccurate' | 'outdated' | 'sensitive_security' | 'spam_abuse'
  >('inaccurate');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!postId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/posts/${encodeURIComponent(postId)}/flags`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: JSON.stringify({ reason, notes }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok) {
        setError(json.error?.message ?? t('errors.http.422_validation_failed'));
        return;
      }
      setNotes('');
      onFlagged();
      onClose();
    } catch {
      setError(t('errors.client.network_offline'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} title={t('posts.flag_modal.title')} onClose={onClose}>
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Reason</label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value as typeof reason)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="inaccurate">{t('posts.flag_modal.reason_inaccurate')}</option>
            <option value="outdated">{t('posts.flag_modal.reason_outdated')}</option>
            <option value="sensitive_security">
              {t('posts.flag_modal.reason_sensitive_security')}
            </option>
            <option value="spam_abuse">{t('posts.flag_modal.reason_spam_abuse')}</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">
            {t('posts.flag_modal.notes_label')}
          </label>
          <textarea
            required
            minLength={3}
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={submitting}>
            {t('posts.flag_modal.submit_flag')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
