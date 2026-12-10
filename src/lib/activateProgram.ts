import { supabase } from "@/lib/supabase"

/**
 * Make `programId` the user's single active program, deactivating whichever
 * program is currently active. Honours the `programs_active_unique` partial
 * index (one active program per user) and is a no-op when `programId` is
 * already active. See ADR 0036.
 */
export async function activateProgram(
  userId: string,
  programId: string,
): Promise<{ oldProgramId: string | null; newProgramId: string; changed: boolean }> {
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
