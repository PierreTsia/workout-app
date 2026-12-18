import { describe, expect, it } from "vitest"
import type { WorkoutExerciseWithLabel } from "@/types/database"
import {
  clonePreSessionPatch,
  deserializePreSessionPatch,
  emptyPreSessionPatch,
  serializePreSessionPatch,
} from "@/types/preSessionOverrides"

function fakeRow(id: string): WorkoutExerciseWithLabel {
  return {
    id,
    workout_day_id: "d",
    exercise_id: "e",
    exercise: null,
    name_snapshot: "X",
    muscle_snapshot: "m",
    emoji_snapshot: "🏋️",
    sets: 3,
    reps: "10",
    weight: "0",
    rest_seconds: 60,
    sort_order: 0,
    rep_range_min: 8,
    rep_range_max: 12,
    set_range_min: 2,
    set_range_max: 5,
    weight_increment: null,
    max_weight_reached: false,
    template_updated_at: "2020-01-01T00:00:00Z",
  }
}

describe("emptyPreSessionPatch", () => {
  it("returns independent empty structures", () => {
    const a = emptyPreSessionPatch()
    const b = emptyPreSessionPatch()
    a.deletedIds.add("x")
    expect(b.deletedIds.size).toBe(0)
  })
})

describe("clonePreSessionPatch", () => {
  it("deep-copies sets, maps, and added rows array", () => {
    const original = emptyPreSessionPatch()
    original.deletedIds.add("1")
    original.swappedRows.set("r1", fakeRow("r1"))
    original.addedRows.push(fakeRow("add"))

    const copy = clonePreSessionPatch(original)
    expect(copy.deletedIds.has("1")).toBe(true)
    expect(copy.swappedRows.get("r1")?.name_snapshot).toBe("X")
    expect(copy.addedRows).toHaveLength(1)

    copy.deletedIds.delete("1")
    copy.swappedRows.clear()
    copy.addedRows.pop()

    expect(original.deletedIds.has("1")).toBe(true)
    expect(original.swappedRows.size).toBe(1)
    expect(original.addedRows).toHaveLength(1)
  })
})

describe("serializePreSessionPatch / deserializePreSessionPatch", () => {
  it("round-trips sets, map entries, and added rows", () => {
    const p = emptyPreSessionPatch()
    p.deletedIds.add("del")
    p.swappedRows.set("r1", fakeRow("r1"))
    p.addedRows.push(fakeRow("add"))

    const back = deserializePreSessionPatch(serializePreSessionPatch(p))
    expect(back.deletedIds.has("del")).toBe(true)
    expect(back.swappedRows.get("r1")?.id).toBe("r1")
    expect(back.addedRows).toHaveLength(1)
    expect(back.addedRows[0]?.id).toBe("add")
  })

  it("keeps the catalog embed on both swapped and added rows", () => {
    const p = emptyPreSessionPatch()
    const embed = {
      id: "lib-1",
      name: "Développé couché",
      name_en: "Bench Press",
      muscle_group: "Pectoraux",
      equipment: "barbell",
      emoji: "💪",
    }
    p.swappedRows.set("r1", { ...fakeRow("r1"), exercise: embed })
    p.addedRows.push({ ...fakeRow("add"), exercise: embed })

    const back = deserializePreSessionPatch(serializePreSessionPatch(p))

    expect(back.swappedRows.get("r1")?.exercise).toEqual(embed)
    expect(back.addedRows[0]?.exercise).toEqual(embed)
  })

  it("normalises a patch persisted before rows carried an embed", () => {
    // A patch written by an older build has no `exercise` key at all; leaving it
    // undefined would contradict the type every consumer relies on.
    const { exercise: _dropped, ...legacyRow } = fakeRow("legacy")
    const legacy = {
      deletedIds: [] as string[],
      swappedRows: [["r1", legacyRow]],
      addedRows: [legacyRow],
    } as ReturnType<typeof serializePreSessionPatch>

    const back = deserializePreSessionPatch(legacy)

    expect(back.addedRows[0]).toHaveProperty("exercise", null)
    expect(back.swappedRows.get("r1")).toHaveProperty("exercise", null)
  })
})
