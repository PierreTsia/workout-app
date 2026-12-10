import { vi, describe, it, expect, beforeEach } from "vitest"
import { act } from "@testing-library/react"
import { renderHookWithProviders } from "@/test/utils"
import { authAtom } from "@/store/atoms"
import { useCreateDay } from "./useBuilderMutations"

type Update = { id: string; payload: Record<string, unknown> }

const updates: Update[] = []
let currentActive: { id: string } | null = null

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "workout_days") {
        return {
          insert: () => ({
            select: () => ({
              single: () => Promise.resolve({ data: { id: "day-1" }, error: null }),
            }),
          }),
        }
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              maybeSingle: () => Promise.resolve({ data: currentActive, error: null }),
            }),
          }),
        }),
        update: (payload: Record<string, unknown>) => ({
          eq: (_column: string, id: string) => {
            updates.push({ id, payload })
            return Promise.resolve({ error: null })
          },
        }),
      }
    },
  },
}))

beforeEach(() => {
  updates.length = 0
  currentActive = null
})

describe("useCreateDay", () => {
  it("activates a not-yet-active program when its first day lands", async () => {
    currentActive = { id: "old-1" }
    const { result, store } = renderHookWithProviders(() => useCreateDay("draft-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({ label: "Day A", emoji: "💪", sortOrder: 0 })
    })

    expect(updates).toEqual([
      { id: "old-1", payload: { is_active: false } },
      { id: "draft-1", payload: { is_active: true } },
    ])
  })

  it("leaves an already-active program alone", async () => {
    currentActive = { id: "draft-1" }
    const { result, store } = renderHookWithProviders(() => useCreateDay("draft-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({ label: "Day B", emoji: "🔥", sortOrder: 1 })
    })

    expect(updates).toEqual([])
  })
})
