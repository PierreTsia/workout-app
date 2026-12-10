# ADR 0036 — A Program is never active with 0 workout days; blank creation yields an inactive Program Draft

- **Status:** Accepted
- **Date:** 2026-12-10
- **Decided in:** grill session for [#743](https://github.com/PierreTsia/workout-app/issues/743)
- **Relates to:** ADR [0020](https://github.com/PierreTsia/workout-app/blob/main/docs/adr/0020-program-identity-and-score-rubric.md) (**Program** identity)

## Context

The blank / self-directed onboarding path created a **Program** row with `template_id: null`
and **zero workout days**, then navigated to the **Builder** (`file:src/pages/OnboardingPage.tsx`,
`completeBlankProgramAndGoToBuilder`). `hasProgramAtom` was derived from the mere existence of
an **active** `programs` row (`file:src/hooks/useActiveProgram.ts`), not from an exploitable
plan. So a user who left the Builder before adding a day was counted as onboarded, pushed out
of the funnel to Home, and never sent back — the "faux onboardé".

Production aggregate (no identifiers): **9** programs held **0** `workout_day`, **7** of them
empty **and** inactive, and the blank path kept minting new active ones. The glossary already
says a **Program** is *"a named set of **workout days**"* — a zero-day row was never a real
**Program**, but the guard treated it as one.

Constraint discovered in the grill: `/builder/:programId` lives **under** `OnboardingGuard`
(`file:src/router/index.tsx`). Making the guard require ≥ 1 day naively would eject the user
**out of the Builder they just opened** — a bounce, not a fix.

## Decision

We will:

1. **A row is a Program only once it owns ≥ 1 workout day.** A zero-day row is a **Program
   Draft**: neither active, nor exploitable, nor "onboarded". Invariant:
   **a program is never active with 0 `workout_day`** — a Draft that loses its last day falls
   back to inactive. The converse does not hold: a saved program may be inactive *with* days
   (Library "Save" path), so `is_active` is not a function of the day count.
2. **Blank creation writes an inactive Draft.** Both blank writers — onboarding
   (`useGenerateProgram`, `template: null`) and Library (`useCreateProgram`, `is_active:
   false`) — insert inactive and **do not touch the current active program nor the atoms**.
   Deactivation of the previous active program is deferred to the Draft's activation.
3. **Activation on the first day, deactivation on the last.** A Draft becomes active when its
   **first** `workout_day` lands (`useCreateDay` `onSuccess`, guarded by a pre-insert day
   count so adding a day to a saved inactive program does *not* switch the active program);
   an active Program deactivates when its last `workout_day` is deleted (`useDeleteDay`
   `onSuccess`, and only that program's atoms fall). The two-step deactivate-current +
   activate-target logic (guarded by the partial unique index `programs_active_unique`,
   `file:supabase/migrations/20260314000002_create_programs.sql`) is extracted into one
   client helper reused by `useActivateProgram`.
4. **The Builder stays reachable pre-completion.** `OnboardingGuard` exempts
   `/builder/:programId`, so an authoring Draft is not bounced mid-edit.
5. **`hasProgramAtom` keeps its raw meaning** — "an active `programs` row exists". It becomes
   *honest by construction* through (2) and (3): no app path mints an active zero-day program,
   so the raw predicate and "owns a real **Program**" agree. No semantic change to the atom is
   paid for.

Analytics is untouched here: the blank `program_created` event still fires at Draft creation;
its reclassification (draft vs real) belongs to #742.

## Consequences

- **Positive:** the "faux onboardé" closes at the source; a blank user who leaves empty is
  bounced back to onboarding (`useOnboardingResume` → `path`, no re-questionnaire); a working
  program is never replaced by an empty Draft; the guard is honest without a day-count query.
- **Negative:** an inert **Program Draft** row persists if the user abandons it (inactive
  residue — backfill of the 9 historical rows is a separate ticket). An existing user who
  deletes the last day of their active program is bounced to onboarding.
- **Follow-ups:** extract `activateProgram` and wire it into `useCreateDay` / `useDeleteDay`;
  reclassify the blank `program_created` event (#742).

## Alternatives considered

| Option | Why we didn't pick it |
|---|---|
| Guard predicate = "active program has ≥ 1 day" | Would bounce a Library user creating a new blank program (its old program is deactivated, the new one is empty) — a regression, and it changes an atom read in ~14 files. |
| Delete / deactivate the empty program when leaving the Builder | "Leaving" (back button, tab close) is fuzzy and risks destroying in-progress work; no clean detection point. |
| Postgres trigger activating the parent on first `workout_day` | Catches all writers but hides the behaviour, for a case only the Builder triggers; a shared client helper is more legible. |
| Seed a skeleton day so the Builder is never empty | Contradicts the "blank" intent of the path. |
