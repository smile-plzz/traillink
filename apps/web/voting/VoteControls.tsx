'use client';

import React, { useState } from 'react';
import { useI18n } from '../i18n';
import { getOrCreateAnonymousVotingId } from '../offline/indexeddb';
import { useOffline } from '../offline/OfflineProvider';

export interface VoteSummaryData {
  total: number;
  useful: number;
  outdated: number;
  corroborate: number;
  not_useful: number;
  authenticated_votes: number;
  anonymous_votes: number;
}

export function VoteControls({
  postId,
  initialSummary,
  votingFrozen,
}: {
  postId: string;
  initialSummary: VoteSummaryData;
  votingFrozen: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const { isOnline, queueDraft } = useOffline();
  const [summary, setSummary] = useState<VoteSummaryData>(initialSummary);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [needsChallenge, setNeedsChallenge] = useState(false);
  const [pendingVoteType, setPendingVoteType] = useState<'useful' | 'outdated' | null>(null);
  const [challengeInput, setChallengeInput] = useState('');

  if (votingFrozen) {
    return (
      <p
        data-testid={`voting-frozen-${postId}`}
        className="mt-2 rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700"
      >
        {t('voting.frozen_moderated_item')}
      </p>
    );
  }

  const submitVote = async (
    voteType: 'useful' | 'outdated',
    challengeToken?: string,
  ): Promise<void> => {
    setBusy(true);
    setFeedback(null);
    try {
      const anonId = await getOrCreateAnonymousVotingId();
      const idempotencyKey = crypto.randomUUID();

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        await queueDraft({
          idempotency_key: idempotencyKey,
          operation_type: 'vote_cast',
          label: `Vote (${voteType})`,
          payload: { post_id: postId, vote_type: voteType },
        });
        setFeedback(t('voting.queued_offline'));
        return;
      }

      const res = await fetch('/api/v1/votes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          'X-Anonymous-Voting-Id': anonId,
          ...(challengeToken ? { 'X-Turnstile-Token': challengeToken } : {}),
        },
        body: JSON.stringify({
          post_id: postId,
          vote_type: voteType,
          is_active: true,
        }),
      });

      if (res.status === 428) {
        setNeedsChallenge(true);
        setPendingVoteType(voteType);
        return;
      }

      const data = (await res.json()) as {
        vote_summary?: VoteSummaryData;
        error?: { message: string };
      };
      if (!res.ok) {
        setFeedback(data.error?.message ?? t('voting.rate_limited_notice'));
        return;
      }
      if (data.vote_summary) {
        setSummary(data.vote_summary);
      }
      setNeedsChallenge(false);
      setPendingVoteType(null);
      setFeedback(t('voting.already_voted'));
    } catch {
      setFeedback(t('voting.queued_offline'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 border-t border-slate-100 pt-2.5" data-testid={`vote-controls-${postId}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void submitVote('useful')}
            data-testid={`vote-useful-${postId}`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-emerald-50 disabled:opacity-50"
          >
            <span>👍</span>
            <span>{t('voting.helpful_confirm')}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold">
              {summary.useful}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void submitVote('outdated')}
            data-testid={`vote-outdated-${postId}`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-amber-50 disabled:opacity-50"
          >
            <span>🕒</span>
            <span>{t('voting.outdated_flag')}</span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold">
              {summary.outdated}
            </span>
          </button>
        </div>

        <span className="text-[11px] text-slate-500">
          {t('voting.integrity_breakdown', {
            auth: summary.authenticated_votes,
            anon: summary.anonymous_votes,
          })}
        </span>
      </div>

      <p className="mt-1.5 text-[11px] text-slate-500">{t('voting.notice_isolation_note')}</p>

      {feedback && (
        <p className="mt-1 text-xs font-medium text-emerald-800" role="status">
          {feedback}
        </p>
      )}

      {needsChallenge && pendingVoteType && (
        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs">
          <p className="font-semibold text-amber-950">
            Turnstile Verification Required (Burst Velocity Guard)
          </p>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={challengeInput}
              onChange={(e) => setChallengeInput(e.target.value)}
              placeholder="Enter verification token..."
              className="flex-1 rounded border border-amber-300 bg-white px-2 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                void submitVote(pendingVoteType, challengeInput || 'verified-human-pass')
              }
              className="rounded bg-amber-800 px-3 py-1 font-semibold text-white"
            >
              Verify & Vote
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
