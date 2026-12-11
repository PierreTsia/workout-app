import { describe, expect, it, vi } from "vitest"
import { screen } from "@testing-library/react"
import { renderWithProviders } from "@/test/utils"
import type { WorkoutDayWithExerciseCount } from "@/hooks/useWorkoutDays"

vi.mock("@/lib/supabase", () => ({ supabase: { from: vi.fn() } }))

const program = {
  id: "p-1",
  name: "My Program",
  is_active: false,
  archived_at: null,
  template_id: null,
  created_at: "",
}

const useProgram = vi.hoisted(() => vi.fn())
vi.mock("@/hooks/useProgram", () => ({ useProgram }))

const useWorkoutDays = vi.hoisted(() => vi.fn())
vi.mock("@/hooks/useWorkoutDays", () => ({ useWorkoutDays }))

vi.mock("@/hooks/useUpdateProgramName", () => ({
  useUpdateProgramName: () => ({ mutate: vi.fn(), isPending: false }),
}))

vi.mock("@/hooks/useActivateProgram", () => ({
  useActivateProgram: () => ({ mutate: vi.fn(), isPending: false }),
}))

import { BuilderHeader } from "./BuilderHeader"

function makeDay(): WorkoutDayWithExerciseCount {
  return {
    id: "day-1",
    user_id: "user-1",
    program_id: "p-1",
    label: "Push A",
    emoji: "🔥",
    sort_order: 0,
    created_at: "",
    saved_at: null,
    exerciseCount: 0,
  }
}

function renderHeader(days: WorkoutDayWithExerciseCount[]) {
  useProgram.mockReturnValue({ data: program })
  useWorkoutDays.mockReturnValue({ data: days })
  return renderWithProviders(
    <BuilderHeader
      programId="p-1"
      saveStatus="idle"
      viewTitle="Workout builder"
      onBack={() => {}}
    />,
  )
}

describe("BuilderHeader", () => {
  it("hides Activate on a program with no workout day", () => {
    renderHeader([])
    expect(screen.queryByRole("button", { name: /activate/i })).toBeNull()
  })

  it("shows Activate on an inactive program that owns a day", () => {
    renderHeader([makeDay()])
    expect(screen.getByRole("button", { name: /activate/i })).toBeInTheDocument()
  })
})
