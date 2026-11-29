'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Button, Card, EmptyState, TierBadge } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { OfficialAccessStatus } from '@design/tokens';

interface AdminOverviewData {
  is_admin: boolean;
  is_l4_verifier: boolean;
  withheld_posts: Array<{
    id: string;
    destination_id: string;
    author_name: string;
    title: string | null;
    body: string;
    screening_hits: string[];
    created_at: string;
  }>;
  flagged_posts: Array<{
    id: string;
    author_name: string;
    body: string;
    moderation_status: string;
  }>;
  geo_suggestions: Array<{
    id: string;
    suggestion_type: string;
    proposed_name_en: string;
    proposed_name_bn: string;
    rationale: string;
    status: string;
  }>;
  pending_routes: Array<{
    id: string;
    name_en: string;
    name_bn: string;
    distance_km: number;
    moderation_status: string;
  }>;
  notice_alerts: Array<{
    id: string;
    destination_id: string;
    reason: string;
    status: string;
  }>;
  verification_requests: Array<{
    id: string;
    user_id: string;
    requested_tier: string;
    evidence_note: string;
    target_listing_id: string | null;
    status: string;
  }>;
  users: Array<{
    id: string;
    email: string;
    display_name: string;
    role: string;
    verification_tier: string;
  }>;
  vote_anomalies: Array<{
    id: string;
    post_id: string;
    ephemeral_signal_hash: string;
    anomaly_type: string;
    count_in_window: number;
    created_at: string;
  }>;
  audit_logs: Array<{
    id: string;
    action: string;
    previous_tier: string;
    new_tier: string;
    reason: string;
    created_at: string;
  }>;
}

export default function AdminPage(): React.JSX.Element {
  const { t } = useI18n();
  const { principal, openAuthModal } = useAuth();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [tab, setTab] = useState<
    'withheld' | 'moderation' | 'geo' | 'routes' | 'notices' | 'verifications' | 'audit'
  >('withheld');
  const [redactedInputs, setRedactedInputs] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  // L4 Official Notice Publisher state
  const [noticeDestSlug, setNoticeDestSlug] = useState('baklai-para');
  const [noticeStatus, setNoticeStatus] = useState<OfficialAccessStatus>('restricted');
  const [noticeSummaryEn, setNoticeSummaryEn] = useState('');
  const [noticeSummaryBn, setNoticeSummaryBn] = useState('');
  const [noticeSource, setNoticeSource] = useState('Bandarban District Administration Advisory');

  const loadOverview = useCallback(async () => {
    const res = await fetch('/api/v1/admin/overview', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as AdminOverviewData;
      setData(json);
    } else {
      setData(null);
    }
  }, []);

  useEffect(() => {
    if (principal.is_authenticated) {
      void loadOverview();
    }
  }, [principal.is_authenticated, loadOverview]);

  const actOnPost = async (
    postId: string,
    action: 'hide' | 'dispute' | 'restore' | 'reject' | 'redact',
  ): Promise<void> => {
    setFeedback(null);
    const res = await fetch(`/api/v1/admin/moderation/posts/${postId}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        action,
        reason: `Moderator ${action} action`,
        ...(action === 'redact'
          ? {
              redacted_summary:
                redactedInputs[postId] ||
                'Local access restrictions reported; verify with Upazila desk before travel.',
            }
          : {}),
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setFeedback(json.error?.message ?? 'Action failed.');
      return;
    }
    setFeedback(`Post ${postId.slice(0, 8)} updated (${action}).`);
    await loadOverview();
  };

  const decideSuggestion = async (
    suggestionId: string,
    decision: 'approve' | 'reject',
  ): Promise<void> => {
    const res = await fetch(`/api/v1/admin/suggestions/${suggestionId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        decision,
        decision_rationale: `Admin ${decision} after coordinate & bilingual check`,
      }),
    });
    if (res.ok) {
      setFeedback(`Geo suggestion ${decision}d.`);
      await loadOverview();
    }
  };

  const decideRoute = async (routeId: string, decision: 'approve' | 'reject'): Promise<void> => {
    const res = await fetch(`/api/v1/admin/routes/${routeId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ decision, reason: `Route ${decision}d by admin` }),
    });
    if (res.ok) {
      setFeedback(`Route proposal ${decision}d.`);
      await loadOverview();
    }
  };

  const publishOfficialNotice = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setFeedback(null);
    const res = await fetch('/api/v1/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        destination_id: noticeDestSlug,
        restriction_type: noticeStatus,
        summary_en: noticeSummaryEn,
        summary_bn: noticeSummaryBn,
        source_reference: noticeSource,
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setFeedback(json.error?.message ?? 'Notice publish failed.');
      return;
    }
    setNoticeSummaryEn('');
    setNoticeSummaryBn('');
    setFeedback('L4 Official Access Notice published.');
    await loadOverview();
  };

  const decideVerification = async (
    userId: string,
    action: 'approve_l3' | 'appoint_l4' | 'revoke_to_l1',
    requestId?: string,
    assignListingId?: string | null,
  ): Promise<void> => {
    const res = await fetch('/api/v1/admin/verifications/decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        user_id: userId,
        request_id: requestId,
        action,
        assign_listing_id: assignListingId ?? undefined,
        reason: `Admin governance action: ${action}`,
      }),
    });
    const json = (await res.json()) as { error?: { message: string } };
    if (!res.ok) {
      setFeedback(json.error?.message ?? 'Verification update failed.');
      return;
    }
    setFeedback(`Updated verification tier (${action}).`);
    await loadOverview();
  };

  if (!principal.is_authenticated) {
    return (
      <EmptyState
        title="Administrator or L4 Notice Verifier sign-in required"
        action={
          <Button type="button" onClick={() => openAuthModal()}>
            {t('nav.sign_in')}
          </Button>
        }
      />
    );
  }

  if (!data) {
    return (
      <EmptyState title="Access denied — Administrator or L4 Notice Verifier account required." />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-slate-900">{t('admin.nav_title')}</h1>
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

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['withheld', `${t('admin.tabs.withheld_sensitive')} (${data.withheld_posts.length})`],
            ['moderation', `${t('admin.tabs.moderation')} (${data.flagged_posts.length})`],
            ['geo', `${t('admin.tabs.geo_suggestions')} (${data.geo_suggestions.length})`],
            ['routes', `${t('admin.tabs.route_proposals')} (${data.pending_routes.length})`],
            ['notices', `${t('admin.tabs.notice_alerts')} (${data.notice_alerts.length})`],
            ['verifications', t('admin.tabs.verifications')],
            ['audit', t('admin.tabs.audit_log')],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            variant={tab === key ? 'primary' : 'secondary'}
            onClick={() => setTab(key)}
            data-testid={`admin-tab-${key}`}
            className="text-xs"
          >
            {label}
          </Button>
        ))}
      </div>

      {tab === 'withheld' && (
        <div className="space-y-3">
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">
            {t('admin.moderation.raw_body_restricted_warning')}
          </p>
          {data.withheld_posts.length === 0 ? (
            <EmptyState title="No withheld Section 7.4 reports pending review." />
          ) : (
            data.withheld_posts.map((p) => (
              <Card key={p.id} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-rose-800">
                    Withheld 7.4 · Hits: {p.screening_hits.join(', ')}
                  </span>
                  <span className="text-xs text-slate-500">Author: {p.author_name}</span>
                </div>
                <p className="rounded bg-slate-100 p-2.5 text-xs text-slate-800">{p.body}</p>
                <input
                  type="text"
                  value={redactedInputs[p.id] ?? ''}
                  onChange={(e) =>
                    setRedactedInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                  }
                  placeholder="Optional sanitized non-tactical summary..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={() => void actOnPost(p.id, 'redact')}
                    className="text-xs"
                  >
                    {t('admin.moderation.publish_sanitized_summary')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => void actOnPost(p.id, 'reject')}
                    className="text-xs"
                  >
                    {t('admin.moderation.reject_sensitive')}
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-3">
          {data.flagged_posts.length === 0 ? (
            <EmptyState title="No flagged or hidden posts." />
          ) : (
            data.flagged_posts.map((p) => (
              <Card key={p.id} className="space-y-2">
                <p className="text-xs font-bold uppercase text-slate-600">{p.moderation_status}</p>
                <p className="text-sm text-slate-900">{p.body}</p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void actOnPost(p.id, 'restore')}
                    className="text-xs"
                  >
                    {t('admin.moderation.restore_post')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => void actOnPost(p.id, 'hide')}
                    className="text-xs"
                  >
                    {t('admin.moderation.hide_post')}
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'geo' && (
        <div className="space-y-3">
          {data.geo_suggestions.length === 0 ? (
            <EmptyState title="No geo suggestions queued." />
          ) : (
            data.geo_suggestions.map((s) => (
              <Card key={s.id} className="space-y-2">
                <p className="text-sm font-bold text-slate-900">
                  {s.proposed_name_en} / {s.proposed_name_bn} ({s.status})
                </p>
                <p className="text-xs text-slate-600">{s.rationale}</p>
                {s.status === 'pending' && (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      onClick={() => void decideSuggestion(s.id, 'approve')}
                      className="text-xs"
                    >
                      {t('admin.geo.approve_merge')}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => void decideSuggestion(s.id, 'reject')}
                      className="text-xs"
                    >
                      {t('admin.geo.reject_suggestion')}
                    </Button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'routes' && (
        <div className="space-y-3">
          {data.pending_routes.length === 0 ? (
            <EmptyState title="No route proposals awaiting approval." />
          ) : (
            data.pending_routes.map((r) => (
              <Card key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {r.name_en} ({r.distance_km} km)
                  </p>
                  <p className="text-xs text-slate-500">{r.name_bn}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    onClick={() => void decideRoute(r.id, 'approve')}
                    className="text-xs"
                  >
                    {t('admin.routes.approve_route')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => void decideRoute(r.id, 'reject')}
                    className="text-xs"
                  >
                    {t('admin.routes.reject_route')}
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'notices' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              {t('notices.l4_author.form_title')}
            </h2>
            <p className="text-xs text-slate-600">
              {t('notices.l4_author.non_tactical_policy_note')}
            </p>

            {!data.is_l4_verifier ? (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {t('errors.http.403_l4_only_notice')}
              </p>
            ) : (
              <form onSubmit={(e) => void publishOfficialNotice(e)} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={noticeDestSlug}
                    onChange={(e) => setNoticeDestSlug(e.target.value)}
                    placeholder="Destination slug (e.g. baklai-para)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={noticeStatus}
                    onChange={(e) => setNoticeStatus(e.target.value as OfficialAccessStatus)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="open">Open</option>
                    <option value="restricted">Restricted</option>
                    <option value="permit_required">Permit Required</option>
                    <option value="closed">Closed</option>
                    <option value="seasonal_closure">Seasonal Closure</option>
                  </select>
                </div>
                <textarea
                  required
                  minLength={5}
                  rows={2}
                  placeholder="Official Summary (English)"
                  value={noticeSummaryEn}
                  onChange={(e) => setNoticeSummaryEn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <textarea
                  required
                  minLength={2}
                  rows={2}
                  placeholder="আনুষ্ঠানিক সারাংশ (বাংলা)"
                  value={noticeSummaryBn}
                  onChange={(e) => setNoticeSummaryBn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={noticeSource}
                  onChange={(e) => setNoticeSource(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <Button type="submit">{t('notices.l4_author.publish_notice')}</Button>
              </form>
            )}
          </Card>

          {data.notice_alerts.map((a) => (
            <Card key={a.id} className="text-xs">
              <strong>Alert ({a.status}):</strong> {a.reason}
            </Card>
          ))}
        </div>
      )}

      {tab === 'verifications' && (
        <div className="space-y-4">
          <Card className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">Pending L2/L3 Requests</h2>
            {data.verification_requests.length === 0 ? (
              <p className="text-xs text-slate-500">No pending requests.</p>
            ) : (
              data.verification_requests.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs"
                >
                  <span>
                    {r.requested_tier} ({r.status}): {r.evidence_note}
                  </span>
                  {r.status === 'pending' && r.requested_tier === 'L3' && (
                    <Button
                      type="button"
                      onClick={() =>
                        void decideVerification(r.user_id, 'approve_l3', r.id, r.target_listing_id)
                      }
                      className="text-xs"
                    >
                      {t('admin.verifications.grant_l3')}
                    </Button>
                  )}
                </div>
              ))
            )}
          </Card>

          <Card className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">User Tiers & L4 Appointment</h2>
            {data.users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-xs"
              >
                <span>
                  <strong>{u.display_name}</strong> ({u.email}) — {u.role} / {u.verification_tier}
                </span>
                <div className="flex gap-2">
                  {u.verification_tier !== 'L4' && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void decideVerification(u.id, 'appoint_l4')}
                      className="text-xs"
                    >
                      {t('admin.verifications.grant_l4')}
                    </Button>
                  )}
                  {u.verification_tier !== 'L1' && (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={() => void decideVerification(u.id, 'revoke_to_l1')}
                      className="text-xs"
                    >
                      {t('admin.verifications.revoke_tier')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <Card className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              Vote Abuse Anomalies ({data.vote_anomalies.length})
            </h2>
            {data.vote_anomalies.map((v) => (
              <p key={v.id} className="text-xs text-slate-700">
                {v.anomaly_type} on post {v.post_id.slice(0, 8)} (signal hash:{' '}
                {v.ephemeral_signal_hash}, count: {v.count_in_window})
              </p>
            ))}
          </Card>
          <Card className="space-y-2">
            <h2 className="text-sm font-bold text-slate-900">
              Immutable Verification Audit Log ({data.audit_logs.length})
            </h2>
            {data.audit_logs.map((l) => (
              <p key={l.id} className="text-xs text-slate-700">
                [{l.created_at}] {l.action}: {l.previous_tier} → {l.new_tier} — {l.reason}
              </p>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
