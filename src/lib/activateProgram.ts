import { supabase } from "@/lib/supabase"

/**
 * Make `programId` the user's single active program, deactivating whichever
 * program is currently active. Honours the `programs_active_unique` partial
 * index (one active program per user) and is a no-op when `programId` is
 * already active. A Program Draft with 0 workout day is refused — a program is
 * never active with 0 day (ADR 0036).
 */
export async function activateProgram(
  userId: string,
  programId: string,
): Promise<{ oldProgramId: string | null; newProgramId: string; changed: boolean }> {
  const { count, error: countError } = await supabase
    .from("workout_days")
    .select("id", { count: "exact", head: true })
    .eq("program_id", programId)
  if (countError) throw countError
  if ((count ?? 0) === 0) {
    throw new Error("Cannot activate a program with no workout day")
  }

  const { data: current } = await supabase
    .from("programs")
    .select("id")
    .eq("user_id", userId)
    .eq("is_active", true)
    .maybeSingle()

  const oldProgramId = current?.id ?? null
  if (oldProgramId === programId) {
    return { oldProgramId, newProgramId: programId, changed: false }
  }

  if (oldProgramId) {
    const { error } = await supabase
      .from("programs")
      .update({ is_active: false })
      .eq("id", oldProgramId)
    if (error) throw error
  }

  const { error } = await supabase
    .from("programs")
    .update({ is_active: true })
    .eq("id", programId)
  if (error) {
    if (oldProgramId) {
      const { error: rollbackError } = await supabase
        .from("programs")
        .update({ is_active: true })
        .eq("id", oldProgramId)
      if (rollbackError) {
        throw new Error(
          `Activation failed and rollback also failed: ${error.message} | Rollback: ${rollbackError.message}`,
        )
      }
    }
    throw error
  }

  return { oldProgramId, newProgramId: programId, changed: true }
}
