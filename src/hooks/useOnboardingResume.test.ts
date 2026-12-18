import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, waitFor } from "@testing-library/react"
import { renderHookWithProviders } from "@/test/utils"
import { supabase } from "@/lib/supabase"
import { authAtom } from "@/store/atoms"
import { useOnboardingResume } from "./useOnboardingResume"
import * as featureFlags from "@/lib/featureFlags"
import type { UserProfile } from "@/types/onboarding"

// Build a chainable Supabase query mock that lets us pre-program the
// `.maybeSingle()` resolution without exploding on the intermediate
// `.select`/`.eq`/`.in`/`.order`/`.limit`/`.gt` no-ops the production code chains.
const calls: { method: string; args: unknown[] }[] = []

function chain(maybeSingle: Promise<{ data: unknown; error: unknown }>) {
  const builder: Record<string, unknown> = {}
  for (const m of ["select", "eq", "in", "order", "limit", "gt"]) {
    builder[m] = vi.fn((...args: unknown[]) => {
      calls.push({ method: m, args })
      return builder
    })
  }
  builder.maybeSingle = vi.fn(() => maybeSingle)
  return builder
}

vi.mock("@/lib/supabase", () => ({
  supabase: { from: vi.fn() },
}))

const fromMock = vi.mocked(supabase.from)

const PROFILE: UserProfile = {
  user_id: "u1",
  display_name: null,
  avatar_url: null,
  gender: "female",
  age: 30,
  weight_kg: 65,
  goal: "hypertrophy",
  experience: "beginner",
  equipment: "gym",
  training_days_per_week: 3,
  session_duration_minutes: 45,
  active_title_tier_id: null,
  timezone: "Europe/Paris",
  locale: null,
  created_at: "2026-05-08T10:00:00Z",
  updated_at: "2026-05-08T10:00:00Z",
}

const AUTHED_USER = { id: "u1", email: "x@y.z" }

beforeEach(() => {
  fromMock.mockReset()
  calls.length = 0
  vi.spyOn(featureFlags, "isEmbeddedAgentEnabled").mockReturnValue(true)
})

afterEach(() => {
  vi.restoreAllMocks()
})

function setupSupabase(opts: {
  profile: UserProfile | null
  thread?: {
    status: "open" | "preview_ready"
    userTurns?: number
    assistantTurns?: number
  } | null
}) {
  fromMock.mockImplementation((table: string) => {
    if (table === "user_profiles") {
      return chain(Promise.resolve({ data: opts.profile, error: null })) as never
    }
    if (table === "embedded_agent_threads") {
      return chain(
        Promise.resolve({
          data: opts.thread
            ? {
                status: opts.thread.status,
                user_turn_count: opts.thread.userTurns ?? 0,
                assistant_turn_count: opts.thread.assistantTurns ?? 0,
              }
            : null,
          error: null,
        }),
      ) as never
    }
    throw new Error(`unexpected supabase.from('${table}')`)
  })
}

describe("useOnboardingResume", () => {
  it("returns initialStep='welcome' when there's no user_profiles row (genuinely fresh user)", async () => {
    setupSupabase({ profile: null })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("welcome")
    expect(result.current.profile).toBeNull()
  })

  it("returns initialStep='path' when the user already has a profile but no embedded thread (questionnaire done, AI path not started)", async () => {
    setupSupabase({ profile: PROFILE, thread: null })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("path")
    expect(result.current.profile).toEqual(PROFILE)
  })

  it("returns initialStep='embedded_chat' when an active 'open' thread has at least one turn (resume mid-conversation)", async () => {
    setupSupabase({ profile: PROFILE, thread: { status: "open", userTurns: 2 } })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("embedded_chat")
    expect(result.current.profile).toEqual(PROFILE)
  })

  it("returns initialStep='path' for an 'open' thread with zero turns (ghost chat the user never started)", async () => {
    setupSupabase({ profile: PROFILE, thread: { status: "open" } })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("path")
    expect(result.current.profile).toEqual(PROFILE)
  })

  it("ignores threads untouched for over 7 days (staleness guard, no ghost resume)", async () => {
    setupSupabase({ profile: PROFILE, thread: { status: "open", userTurns: 2 } })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const gt = calls.find((c) => c.method === "gt")
    expect(gt?.args[0]).toBe("updated_at")
    const cutoff = Date.parse(gt?.args[1] as string)
    expect(Date.now() - cutoff).toBeGreaterThan(6 * 24 * 60 * 60 * 1000)
  })

  it("returns initialStep='embedded_preview' when a 'preview_ready' thread exists (resume at confirm screen)", async () => {
    setupSupabase({ profile: PROFILE, thread: { status: "preview_ready" } })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("embedded_preview")
    expect(result.current.profile).toEqual(PROFILE)
  })

  it("never queries embedded_agent_threads when the embedded agent feature flag is off (legacy path users don't pay the round trip)", async () => {
    vi.spyOn(featureFlags, "isEmbeddedAgentEnabled").mockReturnValue(false)
    setupSupabase({ profile: PROFILE })

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.initialStep).toBe("path")
    // Only user_profiles should have been queried.
    const tablesQueried = fromMock.mock.calls.map((c) => c[0])
    expect(tablesQueried).toContain("user_profiles")
    expect(tablesQueried).not.toContain("embedded_agent_threads")
  })

  it("reports isLoading=true while the queries are in flight (so OnboardingPage can render a spinner instead of flashing 'welcome')", async () => {
    // Never resolve to keep the queries pending — we only want to assert the
    // loading state, not the final value.
    fromMock.mockImplementation(() => chain(new Promise<never>(() => {})) as never)

    const { result, store } = renderHookWithProviders(() => useOnboardingResume())
    act(() => { store.set(authAtom, AUTHED_USER as never) })

    expect(result.current.isLoading).toBe(true)
  })
})
