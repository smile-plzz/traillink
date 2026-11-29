-- ============================================================================
-- TrailLink Release 1 MVP — Migration 0003: Atomic Rate Limits & 30d Retention
-- ============================================================================
-- Task: T-203 | Owner: A3 (Data & Geo)
-- Target Engine: Supabase PostgreSQL 15/16+
--
-- Implements Gate G1 Locked Decisions:
--   1. PostgreSQL atomic rate-limit bucket table + RPC:
--      consume_rate_limit_bucket(p_bucket_key, p_max_tokens, p_window_seconds)
--   2. 30-day vote_anomaly_events TTL purge:
--      purge_expired_vote_anomalies(p_retention_days DEFAULT 30)
--   3. Section 7.4 30-day permanently rejected withheld_review/under_review
--      tactical text purge (retaining sanitized audit_logs record):
--      purge_expired_rejected_withheld_posts(p_retention_days DEFAULT 30)
-- ============================================================================

-- ============================================================================
-- 1. PostgreSQL Atomic Rate-Limit Buckets (Gate G1 Open Decision #2)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
  bucket_key     TEXT PRIMARY KEY CHECK (char_length(trim(bucket_key)) > 0),
  tokens_used    INT NOT NULL DEFAULT 0 CHECK (tokens_used >= 0),
  window_start   TIMESTAMPTZ NOT NULL DEFAULT now(),
  window_ends_at TIMESTAMPTZ NOT NULL,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (window_ends_at >= window_start)
);

COMMENT ON TABLE public.rate_limit_buckets IS
  'Atomic sliding/fixed window rate-limit buckets in PostgreSQL (zero extra Redis infra per Gate G1). Accessed strictly via consume_rate_limit_bucket() or service_role.';

CREATE INDEX IF NOT EXISTS idx_rate_limit_buckets_window_ends
  ON public.rate_limit_buckets (window_ends_at);

ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.rate_limit_buckets FROM anon, authenticated;

CREATE POLICY rate_limit_buckets_admin_only
  ON public.rate_limit_buckets
  FOR ALL
  TO authenticated
  USING (public.auth_is_admin())
  WITH CHECK (public.auth_is_admin());

CREATE OR REPLACE FUNCTION public.consume_rate_limit_bucket(
  p_bucket_key TEXT,
  p_max_tokens INT,
  p_window_seconds INT
)
RETURNS TABLE (
  allowed BOOLEAN,
  remaining INT,
  retry_after_seconds INT,
  reset_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now         TIMESTAMPTZ := clock_timestamp();
  v_window_end  TIMESTAMPTZ;
  v_tokens_used INT;
  v_reset_at    TIMESTAMPTZ;
BEGIN
  IF p_bucket_key IS NULL OR char_length(trim(p_bucket_key)) = 0 THEN
    RAISE EXCEPTION 'p_bucket_key must be a non-empty string.'
      USING ERRCODE = '22023';
  END IF;

  IF p_max_tokens IS NULL OR p_max_tokens < 1 THEN
    RAISE EXCEPTION 'p_max_tokens must be >= 1.'
      USING ERRCODE = '22023';
  END IF;

  IF p_window_seconds IS NULL OR p_window_seconds < 1 THEN
    RAISE EXCEPTION 'p_window_seconds must be >= 1.'
      USING ERRCODE = '22023';
  END IF;

  v_window_end := v_now + make_interval(secs => p_window_seconds);

  INSERT INTO public.rate_limit_buckets (
    bucket_key,
    tokens_used,
    window_start,
    window_ends_at,
    updated_at
  )
  VALUES (
    p_bucket_key,
    1,
    v_now,
    v_window_end,
    v_now
  )
  ON CONFLICT (bucket_key) DO UPDATE
  SET
    tokens_used = CASE
      WHEN public.rate_limit_buckets.window_ends_at <= v_now THEN 1
      ELSE public.rate_limit_buckets.tokens_used + 1
    END,
    window_start = CASE
      WHEN public.rate_limit_buckets.window_ends_at <= v_now THEN v_now
      ELSE public.rate_limit_buckets.window_start
    END,
    window_ends_at = CASE
      WHEN public.rate_limit_buckets.window_ends_at <= v_now THEN v_window_end
      ELSE public.rate_limit_buckets.window_ends_at
    END,
    updated_at = v_now
  RETURNING
    public.rate_limit_buckets.tokens_used,
    public.rate_limit_buckets.window_ends_at
  INTO v_tokens_used, v_reset_at;

  allowed := (v_tokens_used <= p_max_tokens);
  remaining := GREATEST(0, p_max_tokens - v_tokens_used);
  IF allowed THEN
    retry_after_seconds := 0;
  ELSE
    retry_after_seconds := GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_reset_at - v_now)))::INT);
  END IF;
  reset_at := v_reset_at;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit_bucket(TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit_bucket(TEXT, INT, INT) TO service_role;

-- ============================================================================
-- 2. 30-Day Vote Anomaly Telemetry Purge (Gate G1 POL-TRUST-001 §9 #7)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.purge_expired_vote_anomalies(
  p_retention_days INT DEFAULT 30
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted_count INT := 0;
BEGIN
  IF p_retention_days IS NULL OR p_retention_days < 1 THEN
    RAISE EXCEPTION 'p_retention_days must be >= 1.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('traillink.retention_purge_active', 'on', true);

  DELETE FROM public.vote_anomaly_events
  WHERE created_at < (now() - make_interval(days => p_retention_days));

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  -- Also prune expired rate-limit buckets and expired idempotency replay records
  DELETE FROM public.rate_limit_buckets
  WHERE window_ends_at < (now() - interval '1 day');

  DELETE FROM public.idempotency_records
  WHERE expires_at < now();

  RETURN v_deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_vote_anomalies(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_vote_anomalies(INT) TO service_role;

-- ============================================================================
-- 3. Section 7.4 30-Day Permanently Rejected Tactical Text Purge (Gate G1)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.purge_expired_rejected_withheld_posts(
  p_retention_days INT DEFAULT 30
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_purged_ids  UUID[];
  v_purged_count INT := 0;
BEGIN
  IF p_retention_days IS NULL OR p_retention_days < 1 THEN
    RAISE EXCEPTION 'p_retention_days must be >= 1.'
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('traillink.retention_purge_active', 'on', true);

  SELECT COALESCE(array_agg(p.id), '{}'::uuid[])
  INTO v_purged_ids
  FROM public.posts p
  WHERE p.moderation_status = 'removed'
    AND (
      p.withhold_reason = 'safety_7_4'
      OR p.sensitivity_flagged_by_user = TRUE
      OR p.sensitivity_auto_matched = TRUE
      OR p.category = 'sensitive_safety'
    )
    AND COALESCE(p.retracted_at, p.updated_at) < (now() - make_interval(days => p_retention_days))
    AND p.body <> '[PURGED_SECTION_7_4_30D]';

  v_purged_count := COALESCE(array_length(v_purged_ids, 1), 0);

  IF v_purged_count = 0 THEN
    RETURN 0;
  END IF;

  -- 1. Purge raw/quarantined revision text and classifier rule hits
  DELETE FROM public.post_revisions
  WHERE post_id = ANY(v_purged_ids);

  DELETE FROM public.post_sensitivity_screenings
  WHERE post_id = ANY(v_purged_ids);

  -- 2. Quarantine and scrub metadata on linked media rows
  UPDATE public.media
  SET
    moderation_status = 'removed',
    storage_bucket = 'private-quarantine',
    cleared_for_restricted_post = FALSE,
    caption_en = NULL,
    caption_bn = NULL,
    alt_text_en = NULL,
    alt_text_bn = NULL
  WHERE post_id = ANY(v_purged_ids);

  -- 3. Scrub tactical title/body on posts while retaining row FK integrity
  UPDATE public.posts
  SET
    title = NULL,
    body = '[PURGED_SECTION_7_4_30D]',
    title_sanitized = TRUE,
    is_sanitized_summary = FALSE
  WHERE id = ANY(v_purged_ids);

  -- 4. Retain sanitized immutable audit trail entries (zero tactical prose)
  INSERT INTO public.audit_logs (
    event_category,
    actor_id,
    target_user_id,
    entity_table,
    entity_id,
    action,
    previous_value,
    new_value,
    reason
  )
  SELECT
    'moderation_override',
    NULL,
    p.author_id,
    'posts',
    p.id,
    'section_7_4_30d_tactical_purge',
    jsonb_build_object('moderation_status', p.moderation_status, 'withhold_reason', p.withhold_reason),
    jsonb_build_object('body_purged', TRUE, 'retention_days', p_retention_days),
    'Automated 30-day Section 7.4 tactical text purge per POL-TRUST-001.'
  FROM public.posts p
  WHERE p.id = ANY(v_purged_ids);

  RETURN v_purged_count;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_rejected_withheld_posts(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_rejected_withheld_posts(INT) TO service_role;

-- ============================================================================
-- 4. Optional pg_cron Scheduling (Supabase Cloud; No-Op When pg_cron Absent)
-- ============================================================================

DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL
     AND to_regprocedure('cron.schedule(text,text,text)') IS NOT NULL THEN
    PERFORM cron.schedule(
      'traillink-purge-vote-anomalies-daily',
      '15 3 * * *',
      $job$SELECT public.purge_expired_vote_anomalies(30);$job$
    );
    PERFORM cron.schedule(
      'traillink-purge-withheld-posts-daily',
      '30 3 * * *',
      $job$SELECT public.purge_expired_rejected_withheld_posts(30);$job$
    );
  END IF;
END $$;
