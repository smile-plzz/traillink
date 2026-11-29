'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button, Card, SafetyDisclaimerBanner } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { ExploreDestinationItem } from '../../explore/ExploreClient';

export default function ContributePage(): React.JSX.Element {
  const { locale, t } = useI18n();
  const { principal, openAuthModal } = useAuth();
  const [destinations, setDestinations] = useState<ExploreDestinationItem[]>([]);

  // Route proposal state
  const [routeNameEn, setRouteNameEn] = useState('');
  const [routeNameBn, setRouteNameBn] = useState('');
  const [routeDescEn, setRouteDescEn] = useState('');
  const [routeDescBn, setRouteDescBn] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'moderate' | 'hard' | 'challenging'>(
    'moderate',
  );
  const [distanceKm, setDistanceKm] = useState('14');
  const [elevGain, setElevGain] = useState('650');
  const [durationHr, setDurationHr] = useState('6');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    'thanchi-bazar',
    'boarding-para',
    'baklai-para',
  ]);
  const [routeMsg, setRouteMsg] = useState<string | null>(null);

  // New destination suggestion state
  const [newPlaceEn, setNewPlaceEn] = useState('');
  const [newPlaceBn, setNewPlaceBn] = useState('');
  const [newPlaceUpazila, setNewPlaceUpazila] = useState('thanchi');
  const [newPlaceLat, setNewPlaceLat] = useState('21.8550');
  const [newPlaceLng, setNewPlaceLng] = useState('92.5100');
  const [newPlaceReason, setNewPlaceReason] = useState('');
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetch('/api/v1/destinations')
      .then((r) => r.json())
      .then((d: { items?: ExploreDestinationItem[] }) => {
        if (d.items) setDestinations(d.items);
      })
      .catch(() => {});
  }, []);

  const toggleStop = (slug: string): void => {
    setSelectedSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const submitRoute = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!principal.is_authenticated) {
      openAuthModal(t('routes.proposal.l1_required_hint'));
      return;
    }
    setRouteMsg(null);
    const res = await fetch('/api/v1/routes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        name_en: routeNameEn,
        name_bn: routeNameBn || routeNameEn,
        description_en: routeDescEn,
        description_bn: routeDescBn || routeDescEn,
        difficulty,
        distance_km: Number(distanceKm),
        elevation_gain_m: Number(elevGain),
        estimated_duration_hr: Number(durationHr),
        destination_slugs: selectedSlugs,
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setRouteMsg(json.error?.message ?? 'Route submission failed.');
      return;
    }
    setRouteNameEn('');
    setRouteNameBn('');
    setRouteDescEn('');
    setRouteDescBn('');
    setRouteMsg(t('routes.proposal.pending_review_notice'));
  };

  const submitNewDestination = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!principal.is_authenticated) {
      openAuthModal();
      return;
    }
    setGeoMsg(null);
    const res = await fetch('/api/v1/suggestions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': crypto.randomUUID(),
      },
      body: JSON.stringify({
        suggestion_type: 'new_destination',
        proposed_name_en: newPlaceEn,
        proposed_name_bn: newPlaceBn,
        proposed_lat: Number(newPlaceLat),
        proposed_lng: Number(newPlaceLng),
        upazila_slug: newPlaceUpazila,
        rationale: newPlaceReason,
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setGeoMsg(json.error?.message ?? 'Suggestion failed.');
      return;
    }
    setNewPlaceEn('');
    setNewPlaceBn('');
    setNewPlaceReason('');
    setGeoMsg('New destination suggestion saved privately for administrator review.');
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">{t('nav.contribute')}</h1>
      <SafetyDisclaimerBanner />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Propose Route (L1+) */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('routes.proposal.title')}</h2>
            <p className="text-xs text-slate-600">{t('routes.proposal.pending_review_notice')}</p>
          </div>

          <form onSubmit={(e) => void submitRoute(e)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Route name (English)"
                value={routeNameEn}
                onChange={(e) => setRouteNameEn(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="রুটের নাম (বাংলা)"
                value={routeNameBn}
                onChange={(e) => setRouteNameBn(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <textarea
              required
              minLength={5}
              rows={2}
              placeholder="Route description & trail notes (English)"
              value={routeDescEn}
              onChange={(e) => setRouteDescEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              >
                <option value="easy">Easy</option>
                <option value="moderate">Moderate</option>
                <option value="hard">Hard</option>
                <option value="challenging">Challenging</option>
              </select>
              <input
                type="number"
                step="0.1"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                placeholder="km"
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
              <input
                type="number"
                value={elevGain}
                onChange={(e) => setElevGain(e.target.value)}
                placeholder="elev m"
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
              <input
                type="number"
                step="0.5"
                value={durationHr}
                onChange={(e) => setDurationHr(e.target.value)}
                placeholder="hours"
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold text-slate-700">
                Select Ordered Stops ({selectedSlugs.length} selected, min 2):
              </p>
              <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {destinations.map((d) => {
                  const active = selectedSlugs.includes(d.slug);
                  return (
                    <button
                      key={d.slug}
                      type="button"
                      onClick={() => toggleStop(d.slug)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {locale === 'bn' ? d.name_bn : d.name_en}
                    </button>
                  );
                })}
              </div>
            </div>

            {routeMsg && (
              <p
                role="status"
                className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
              >
                {routeMsg}
              </p>
            )}

            <Button type="submit" disabled={selectedSlugs.length < 2} className="w-full">
              {t('routes.proposal.submit_for_review')}
            </Button>
          </form>
        </Card>

        {/* Suggest New Destination (L1+) */}
        <Card className="space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Suggest New Para / Landmark</h2>
            <p className="text-xs text-slate-600">
              Suggestions stay private in the review queue until an administrator verifies
              coordinates and bilingual names.
            </p>
          </div>

          <form onSubmit={(e) => void submitNewDestination(e)} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Name (English)"
                value={newPlaceEn}
                onChange={(e) => setNewPlaceEn(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="নাম (বাংলা)"
                value={newPlaceBn}
                onChange={(e) => setNewPlaceBn(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={newPlaceUpazila}
                onChange={(e) => setNewPlaceUpazila(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              >
                <option value="thanchi">Thanchi</option>
                <option value="ruma">Ruma</option>
                <option value="rowangchhari">Rowangchhari</option>
                <option value="alikadam">Alikadam</option>
                <option value="bandarban-sadar">Bandarban Sadar</option>
                <option value="lama">Lama</option>
                <option value="naikhongchhari">Naikhongchhari</option>
              </select>
              <input
                type="number"
                step="0.0001"
                value={newPlaceLat}
                onChange={(e) => setNewPlaceLat(e.target.value)}
                placeholder="Lat"
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
              <input
                type="number"
                step="0.0001"
                value={newPlaceLng}
                onChange={(e) => setNewPlaceLng(e.target.value)}
                placeholder="Lng"
                className="rounded-lg border border-slate-300 px-2 py-2 text-xs"
              />
            </div>

            <textarea
              required
              minLength={5}
              rows={3}
              placeholder="Why should this canonical destination be added?"
              value={newPlaceReason}
              onChange={(e) => setNewPlaceReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            {geoMsg && (
              <p
                role="status"
                className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
              >
                {geoMsg}
              </p>
            )}

            <Button type="submit" variant="secondary" className="w-full">
              Submit Destination Suggestion
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
