import { vi, describe, it, expect, beforeEach } from "vitest"
import { act } from "@testing-library/react"
import { getDefaultStore } from "jotai"
import { renderHookWithProviders } from "@/test/utils"
import { authAtom, hasProgramAtom, activeProgramIdAtom } from "@/store/atoms"
import { useCreateDay, useDeleteDay } from "./useBuilderMutations"

type Update = { id: string; payload: Record<string, unknown> }

const updates: Update[] = []
let currentActive: { id: string } | null = null
let existingDays = 0
let insertedDays = 0

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "workout_days") {
        return {
          insert: () => {
            insertedDays += 1
            return Promise.resolve({ error: null })
          },
          delete: () => ({
            eq: () => Promise.resolve({ error: null }),
          }),
          select: () => ({
            eq: () => Promise.resolve({ count: existingDays + insertedDays, error: null }),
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

const atomStore = getDefaultStore()

beforeEach(() => {
  updates.length = 0
  currentActive = null
  existingDays = 0
  insertedDays = 0
  atomStore.set(hasProgramAtom, false)
  atomStore.set(activeProgramIdAtom, null)
})

describe("useCreateDay", () => {
  it("activates a not-yet-active program when its first day lands", async () => {
    currentActive = { id: "old-1" }
    existingDays = 0
    const { result, store, queryClient } = renderHookWithProviders(() => useCreateDay("draft-1"))
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries")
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
    const invalidatedKeys = invalidateSpy.mock.calls.map(
      (call) => (call[0] as { queryKey: unknown[] }).queryKey,
    )
    expect(invalidatedKeys).toContainEqual(["program", "draft-1"])
  })

  it("leaves an already-active program alone", async () => {
    currentActive = { id: "draft-1" }
    existingDays = 1
    const { result, store } = renderHookWithProviders(() => useCreateDay("draft-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({ label: "Day B", emoji: "🔥", sortOrder: 1 })
    })

    expect(updates).toEqual([])
  })

  it("does not switch the active program when a day is added to a saved (inactive) program that already has days", async () => {
    currentActive = { id: "other-1" }
    existingDays = 2
    const { result, store } = renderHookWithProviders(() => useCreateDay("saved-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({ label: "Day C", emoji: "⚡", sortOrder: 2 })
    })

    expect(updates).toEqual([])
  })
})

describe("useDeleteDay", () => {
  it("deactivates and clears the atoms when the active program loses its last day", async () => {
    existingDays = 0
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
    existingDays = 2
    const { result, store } = renderHookWithProviders(() => useDeleteDay("p-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync("day-1")
    })

    expect(updates).toEqual([])
  })

  it("does not clear the onboarded atoms when emptying a non-active program", async () => {
    existingDays = 0
    atomStore.set(hasProgramAtom, true)
    atomStore.set(activeProgramIdAtom, "active-1")
    const { result, store } = renderHookWithProviders(() => useDeleteDay("saved-1"))
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync("day-1")
    })

    expect(atomStore.get(hasProgramAtom)).toBe(true)
    expect(atomStore.get(activeProgramIdAtom)).toBe("active-1")
  })
})
