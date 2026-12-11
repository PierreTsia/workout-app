import { useEffect } from "react"
import { useAtomValue } from "jotai"
import { useQueryClient } from "@tanstack/react-query"
import { supabase } from "@/lib/supabase"
import { authAtom, hasProgramAtom } from "@/store/atoms"

/**
 * A thread left untouched for this long is abandoned at app open.
 * Mirrors the server-side lazy sweep window (`STALENESS_WINDOW_MS`).
 */
export const ORPHAN_THREAD_STALENESS_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Orphan onboarding-thread self-heal (#741), run at app open from `AppShell`.
 *
 * The Embedded Agent thread cycle only cleans up lazily: an explicit abandon,
 * or `markStaleIfDue` on a *touch* of the thread. A user who leaves the AI flow
 * (template/blank path) and never returns leaves an `open` row forever. At app
 * open we abandon the signed-in user's own active `onboarding` threads when
 * they already have a program (the implicit drop-off) or when the thread is
 * older than 7 days — direct RLS-scoped UPDATE, idempotent. Dormant users who
 * never reopen the app are backfilled once, mirroring ADR 0024.
 */
export function useOrphanThreadClose() {
  const user = useAtomValue(authAtom)
  const hasProgram = useAtomValue(hasProgramAtom)
  const qc = useQueryClient()

  useEffect(() => {
    if (!user) return
    const now = Date.now()
    const threads = supabase
      .from("embedded_agent_threads")
      .update({ status: "abandoned", abandoned_at: new Date(now).toISOString() })
      .eq("user_id", user.id)
      .eq("purpose", "onboarding")
      .in("status", ["open", "preview_ready"])
    const query = hasProgram
      ? threads
      : threads.lt("updated_at", new Date(now - ORPHAN_THREAD_STALENESS_MS).toISOString())

    void query.then(({ error }) => {
      if (error) return
      qc.invalidateQueries({ queryKey: ["embedded-agent-resume-probe"] })
    })
  }, [user, hasProgram, qc])
}
