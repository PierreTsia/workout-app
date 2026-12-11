-- #741 — one-shot backfill of the orphan onboarding threads the lazy cleanup
-- never reached. The Embedded Agent thread cycle only abandons lazily (explicit
-- /abandon, or `markStaleIfDue` on a touch); a user who leaves the AI flow
-- (template/blank path) and never reopens the app leaves an `open` row forever.
--
-- `useOrphanThreadClose` now self-heals at app open (client, RLS-scoped), but a
-- dormant user never triggers it. This server-side sweep abandons every
-- onboarding thread untouched for over 7 days — the same window as the server
-- `STALENESS_WINDOW_MS`. Replay-safe: the predicate no longer matches once the
-- rows are `abandoned`.

UPDATE public.embedded_agent_threads
SET status = 'abandoned',
    abandoned_at = now()
WHERE purpose = 'onboarding'
  AND status in ('open', 'preview_ready')
  AND updated_at < now() - interval '7 days';
