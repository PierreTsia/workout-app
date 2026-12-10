import { vi, describe, it, expect, beforeEach } from "vitest"
import { act } from "@testing-library/react"
import { getDefaultStore } from "jotai"
import { renderHookWithProviders } from "@/test/utils"
import { authAtom, hasProgramAtom, activeProgramIdAtom } from "@/store/atoms"
import { useCreateProgram } from "./useCreateProgram"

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
            single: () => Promise.resolve({ data: { id: "p-2" }, error: null }),
          }),
        }
      },
    }),
  },
}))

const atomStore = getDefaultStore()

beforeEach(() => {
  programInserts.length = 0
  deactivateCalls = 0
  atomStore.set(hasProgramAtom, false)
  atomStore.set(activeProgramIdAtom, null)
})

describe("useCreateProgram", () => {
  it("creates an inactive draft without touching the current active program", async () => {
    const { result, store } = renderHookWithProviders(() => useCreateProgram())
    act(() => {
      store.set(authAtom, { id: "user-1" } as never)
    })

    await act(async () => {
      await result.current.mutateAsync({ name: "My Program" })
    })

    expect(programInserts).toEqual([
      expect.objectContaining({ name: "My Program", is_active: false }),
    ])
    expect(deactivateCalls).toBe(0)
    expect(atomStore.get(hasProgramAtom)).toBe(false)
    expect(atomStore.get(activeProgramIdAtom)).toBe(null)
  })
})
