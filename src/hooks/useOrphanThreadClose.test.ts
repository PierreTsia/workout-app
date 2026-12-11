import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import { act, waitFor } from "@testing-library/react"
import { renderHookWithProviders } from "@/test/utils"
import { supabase } from "@/lib/supabase"
import { authAtom, hasProgramAtom, hasProgramLoadingAtom } from "@/store/atoms"
import { EMBEDDED_THREAD_STALENESS_MS } from "@/lib/embeddedThreadStaleness"
import { useOrphanThreadClose } from "./useOrphanThreadClose"

type Call = { method: string; args: unknown[] }

const calls: Call[] = []
let updateError: unknown = null

function builder() {
  const b: Record<string, unknown> = {}
  for (const method of ["update", "eq", "in", "lt"]) {
    b[method] = (...args: unknown[]) => {
      calls.push({ method, args })
      return b
    }
  }
  b.then = (onFulfilled: (v: { error: unknown }) => unknown) =>
    Promise.resolve({ error: updateError }).then(onFulfilled)
  return b
}

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }))

const fromMock = supabase.from as unknown as Mock

beforeEach(() => {
  calls.length = 0
  updateError = null
  fromMock.mockReset()
  fromMock.mockImplementation((table: string) => {
    calls.push({ method: "from", args: [table] })
    return builder()
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

function methods() {
  return calls.map((c) => c.method)
}

describe("useOrphanThreadClose", () => {
  it("abandons the user's active onboarding threads when they have a program", async () => {
    const { store } = renderHookWithProviders(() => useOrphanThreadClose())
    act(() => {
      store.set(authAtom, { id: "u1" } as never)
      store.set(hasProgramAtom, true)
      store.set(hasProgramLoadingAtom, false)
    })

    await waitFor(() => expect(fromMock).toHaveBeenCalled())
    expect(calls.find((c) => c.method === "update")?.args[0]).toMatchObject({
      status: "abandoned",
    })
    expect(calls).toContainEqual({ method: "eq", args: ["purpose", "onboarding"] })
    expect(calls).toContainEqual({ method: "in", args: ["status", ["open", "preview_ready"]] })
    expect(methods()).not.toContain("lt")
  })

  it("only abandons threads older than 7 days when the user has no program", async () => {
    const { store } = renderHookWithProviders(() => useOrphanThreadClose())
    act(() => {
      store.set(authAtom, { id: "u1" } as never)
      store.set(hasProgramAtom, false)
      store.set(hasProgramLoadingAtom, false)
    })

    await waitFor(() => expect(fromMock).toHaveBeenCalled())
    const lt = calls.find((c) => c.method === "lt")
    expect(lt?.args[0]).toBe("updated_at")
    const cutoff = Date.parse(lt?.args[1] as string)
    expect(Date.now() - cutoff).toBeGreaterThan(EMBEDDED_THREAD_STALENESS_MS - 5000)
  })

  it("does nothing without an authenticated user", () => {
    renderHookWithProviders(() => useOrphanThreadClose())
    expect(fromMock).not.toHaveBeenCalled()
  })
})
