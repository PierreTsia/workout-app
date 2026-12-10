import { vi, describe, it, expect, beforeEach } from "vitest"
import { act } from "@testing-library/react"
import { getDefaultStore } from "jotai"
import { renderHookWithProviders } from "@/test/utils"
import { authAtom, hasProgramAtom, activeProgramIdAtom } from "@/store/atoms"
import { useCreateDay, useDeleteDay } from "./useBuilderMutations"

type Update = { id: string; payload: Record<string, unknown> }

const updates: Update[] = []
let currentActive: { id: string } | null = null
let remainingDays = 1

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
          delete: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
          select: () => ({
            eq: () => Promise.resolve({ count: remainingDays, error: null }),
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
  remainingDays = 1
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

describe("useDeleteDay", () => {
  it("deactivates the program when its last day is removed", async () => {
    remainingDays = 0
    const atomStore = getDefaultStore()
    atomStore.set(hasProgramAtom, true)
    atomStore.set(activeProgramIdAtom, "p-1")
    const { result, store } = renderHookWithProviders(() => useDeleteDay("p-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync("day-1")
    })

    expect(updates).toEqual([{ id: "p-1", payload: { is_active: false } }])
    expect(atomStore.get(hasProgramAtom)).toBe(false)
    expect(atomStore.get(activeProgramIdAtom)).toBe(null)
  })

  it("leaves the program active while a day remains", async () => {
    remainingDays = 2
    const { result, store } = renderHookWithProviders(() => useDeleteDay("p-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync("day-1")
    })

    expect(updates).toEqual([])
  })
})
