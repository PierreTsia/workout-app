import { vi, describe, it, expect, beforeEach } from "vitest"
import { activateProgram } from "./activateProgram"

type Update = { id: string; payload: Record<string, unknown> }

const updates: Update[] = []
let dayCount = 0
let currentActive: { id: string } | null = null

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: (table: string) => {
      if (table === "workout_days") {
        return {
          select: () => ({
            eq: () => Promise.resolve({ count: dayCount, error: null }),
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
  dayCount = 0
  currentActive = null
})

describe("activateProgram", () => {
  it("refuses to activate a program with no workout day, writing nothing", async () => {
    dayCount = 0

    await expect(activateProgram("user-1", "p-1")).rejects.toThrow()
    expect(updates).toEqual([])
  })

  it("activates a program that owns at least one day, deactivating the current one", async () => {
    dayCount = 1
    currentActive = { id: "old-1" }

    const result = await activateProgram("user-1", "p-1")

    expect(updates).toEqual([
      { id: "old-1", payload: { is_active: false } },
      { id: "p-1", payload: { is_active: true } },
    ])
    expect(result).toEqual({ oldProgramId: "old-1", newProgramId: "p-1", changed: true })
  })
})
