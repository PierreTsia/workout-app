import { vi, describe, it, expect, beforeEach } from "vitest"
import { act } from "@testing-library/react"
import { getDefaultStore } from "jotai"
import { renderHookWithProviders } from "@/test/utils"
import { authAtom, hasProgramAtom, activeProgramIdAtom } from "@/store/atoms"
import { useGenerateProgram } from "./useGenerateProgram"

// The hook writes the program atoms through `getDefaultStore()`, not the
// provider store, so the assertions read that same store.
const atomStore = getDefaultStore()

const programInserts: Record<string, unknown>[] = []
let deactivateCalls = 0

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      update: () => ({
        eq: () => ({
          eq: () => {
            deactivateCalls += 1
            return Promise.resolve({ error: null })
          },
        }),
      }),
      insert: (payload: Record<string, unknown>) => {
        programInserts.push(payload)
        return {
          select: () => ({
            single: () => Promise.resolve({ data: { id: "p-1" }, error: null }),
          }),
        }
      },
    }),
  },
}))

beforeEach(() => {
  programInserts.length = 0
  deactivateCalls = 0
  atomStore.set(hasProgramAtom, false)
  atomStore.set(activeProgramIdAtom, null)
})

describe("useGenerateProgram", () => {
  it("creates a blank program inactive and leaves the user not onboarded", async () => {
    const { result, store } = renderHookWithProviders(() => useGenerateProgram())
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({
        template: null,
        profile: { equipment: "gym", experience: "beginner" } as never,
      })
    })

    expect(programInserts).toEqual([
      expect.objectContaining({ template_id: null, is_active: false }),
    ])
    expect(deactivateCalls).toBe(0)
    expect(atomStore.get(hasProgramAtom)).toBe(false)
    expect(atomStore.get(activeProgramIdAtom)).toBe(null)
  })

  it("creates a template program active and marks the user onboarded", async () => {
    const { result, store } = renderHookWithProviders(() => useGenerateProgram())
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({
        template: { id: "t-1", name: "Push", template_days: [] } as never,
        profile: { equipment: "gym", experience: "beginner" } as never,
      })
    })

    expect(programInserts).toEqual([
      expect.objectContaining({ template_id: "t-1", is_active: true }),
    ])
    expect(deactivateCalls).toBe(1)
    expect(atomStore.get(hasProgramAtom)).toBe(true)
    expect(atomStore.get(activeProgramIdAtom)).toBe("p-1")
  })
})
