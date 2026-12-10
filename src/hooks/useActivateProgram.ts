import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtomValue } from "jotai"
import { getDefaultStore } from "jotai"
import { activateProgram } from "@/lib/activateProgram"
import { invalidateProgramIntentQueries } from "@/lib/programScore/queryKeys"
import { authAtom, hasProgramAtom, activeProgramIdAtom } from "@/store/atoms"
import { useTrackEvent } from "@/hooks/useTrackEvent"

const store = getDefaultStore()

export function useActivateProgram() {
  const user = useAtomValue(authAtom)
  const qc = useQueryClient()
  const trackEvent = useTrackEvent()

  return useMutation({
    mutationFn: async ({ programId }: { programId: string }) => {
      if (!user) throw new Error("Not authenticated")

      const { oldProgramId, newProgramId } = await activateProgram(user.id, programId)
      return { oldProgramId, newProgramId }
    },

    onSuccess: ({ oldProgramId, newProgramId }) => {
      store.set(hasProgramAtom, true)
      store.set(activeProgramIdAtom, newProgramId)
      qc.invalidateQueries({ queryKey: ["active-program"] })
      qc.invalidateQueries({ queryKey: ["workout-days"] })
      qc.invalidateQueries({ queryKey: ["user-programs"] })
      invalidateProgramIntentQueries(qc)

      trackEvent.mutate({
        eventType: "program_activated",
        payload: { old_program_id: oldProgramId, new_program_id: newProgramId },
      })
    },
  })
}
