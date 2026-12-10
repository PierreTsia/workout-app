import { useAtomValue } from "jotai"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { hasProgramAtom, hasProgramLoadingAtom } from "@/store/atoms"

export function OnboardingGuard() {
  const hasProgram = useAtomValue(hasProgramAtom)
  const isLoading = useAtomValue(hasProgramLoadingAtom)
  const { pathname } = useLocation()

  if (isLoading) return null

  // The Builder authors a Program Draft before it has any day, so it stays
  // reachable while the user is not yet "onboarded" (ADR 0036).
  if (!hasProgram && !pathname.startsWith("/builder")) {
    return <Navigate to="/onboarding" replace />
  }

  return <Outlet />
}
