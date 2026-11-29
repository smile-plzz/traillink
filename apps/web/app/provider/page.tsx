'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { hasMinTier } from '../../auth/rbac';
import { Button, Card, EmptyState, TierBadge, TrustBadge } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { AvailabilityStatus, VerificationLabel } from '@design/tokens';

interface ListingPanel {
  listing: {
    id: string;
    slug: string;
    name_en: string;
    name_bn: string;
    total_capacity: number;
    assigned_provider_id: string | null;
  };
  provider_latest: {
    availability_status: AvailabilityStatus;
    available_beds: number | null;
    observed_at: string;
    verification_status: VerificationLabel;
  } | null;
}

export default function ProviderPage(): React.JSX.Element {
  const { locale, t } = useI18n();
  const { principal, openAuthModal } = useAuth();
  const [listings, setListings] = useState<ListingPanel[]>([]);
  const [selectedListingId, setSelectedListingId] = useState('');
  const [status, setStatus] = useState<AvailabilityStatus>('available');
  const [beds, setBeds] = useState('5');
  const [note, setNote] = useState('');
  const [evidenceNote, setEvidenceNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadListings = useCallback(async () => {
    const res = await fetch('/api/v1/listings');
    if (res.ok) {
      const json = (await res.json()) as { items: ListingPanel[] };
      setListings(json.items);
      const owned = json.items.find((l) => principal.assigned_listing_ids.includes(l.listing.id));
      if (owned) setSelectedListingId(owned.listing.id);
      else if (json.items[0]) setSelectedListingId(json.items[0].listing.id);
    }
  }, [principal.assigned_listing_ids]);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

  const isL3Linked =
    principal.role === 'provider' &&
    hasMinTier(principal, 'L3') &&
    principal.assigned_listing_ids.length > 0;

  const submitProviderAvailability = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/v1/availability', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        listing_id: selectedListingId,
        source_type: 'provider',
        availability_status: status,
        available_beds: Number(beds) || 0,
        note,
        language: locale,
        observed_at: new Date().toISOString(),
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setFeedback(json.error?.message ?? 'Failed to publish provider update.');
      return;
    }
    setNote('');
    setFeedback('Append-only L3 Provider availability update recorded.');
    await loadListings();
  };

  const applyL3 = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/v1/auth/verification-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        requested_tier: 'L3',
        evidence_note: evidenceNote,
        target_listing_id: selectedListingId || null,
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setFeedback(json.error?.message ?? 'Failed to submit L3 request.');
      return;
    }
    setEvidenceNote('');
    setFeedback('L3 Provider approval request submitted for administrator review.');
  };

  if (!principal.is_authenticated) {
    return (
      <EmptyState
        title="Sign in to access the Local Provider Portal"
        action={
          <Button type="button" onClick={() => openAuthModal()}>
            {t('nav.sign_in')}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {t('common.roles.provider')} Portal
          </h1>
          <p className="text-xs text-slate-600">{t('availability.no_booking_notice')}</p>
        </div>
        <TierBadge tier={principal.verification_tier} />
      </div>

      {feedback && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-950"
        >
          {feedback}
        </p>
      )}

      {isL3Linked ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              {t('availability.submit.provider_update_cta')}
            </h2>
            <TrustBadge label="locally_confirmed" />
          </div>

          <form onSubmit={(e) => void submitProviderAvailability(e)} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Linked Listing</label>
              <select
                value={selectedListingId}
                onChange={(e) => setSelectedListingId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {listings
                  .filter((l) => principal.assigned_listing_ids.includes(l.listing.id))
                  .map((l) => (
                    <option key={l.listing.id} value={l.listing.id}>
                      {locale === 'bn' ? l.listing.name_bn : l.listing.name_en}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AvailabilityStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="available">{t('availability.statuses.available')}</option>
                  <option value="limited">{t('availability.statuses.limited')}</option>
                  <option value="full">{t('availability.statuses.full')}</option>
                  <option value="closed">{t('availability.statuses.closed')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Available Beds</label>
                <input
                  type="number"
                  min={0}
                  value={beds}
                  onChange={(e) => setBeds(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Food, spring water, or arrival clearance note..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <Button type="submit">{t('availability.submit.provider_update_cta')}</Button>
          </form>
        </Card>
      ) : (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-slate-900">{t('auth.verification.apply_l3')}</h2>
          <p className="text-xs text-slate-600">{t('availability.submit.l3_ownership_required')}</p>
          <form onSubmit={(e) => void applyL3(e)} className="space-y-3">
            <select
              value={selectedListingId}
              onChange={(e) => setSelectedListingId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {listings.map((l) => (
                <option key={l.listing.id} value={l.listing.id}>
                  {locale === 'bn' ? l.listing.name_bn : l.listing.name_en}
                </option>
              ))}
            </select>
            <textarea
              required
              minLength={5}
              rows={3}
              value={evidenceNote}
              onChange={(e) => setEvidenceNote(e.target.value)}
              placeholder={t('auth.verification.evidence_label')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <Button type="submit">{t('auth.verification.apply_l3')}</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
