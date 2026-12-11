import { Suspense } from "react"
import { useSetAtom } from "jotai"
import { Outlet, useLocation } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { drawerOpenAtom } from "@/store/atoms"
import { useHydrateLocaleFromProfile } from "@/hooks/useProfileLocale"
import { useSessionOrientationGuard } from "@/hooks/useSessionOrientationGuard"
import { useSessionVisibilityAutoPause } from "@/hooks/useSessionVisibilityAutoPause"
import { useOrphanSessionClose } from "@/hooks/useOrphanSessionClose"
import { useOrphanThreadClose } from "@/hooks/useOrphanThreadClose"
import { OrphanSessionPrompt } from "@/components/workout/OrphanSessionPrompt"
import { SessionTimerChip } from "@/components/SessionTimerChip"
import { FinishSessionButton } from "@/components/workout/FinishSessionButton"
import { SyncStatusChip } from "@/components/SyncStatusChip"
import { SideDrawer } from "@/components/SideDrawer"
import { InstallBanner } from "@/components/InstallBanner"
import { RestTimerPill } from "@/components/RestTimerPill"
import { RouteSkeleton } from "@/components/RouteSkeleton"
import { AchievementRealtimeProvider } from "@/components/achievements/AchievementRealtimeProvider"
import { AchievementUnlockOverlay } from "@/components/achievements/AchievementUnlockOverlay"

export function AppShell() {
  const { t } = useTranslation()
  const setDrawerOpen = useSetAtom(drawerOpenAtom)
  // Runs where auth is already resolved, which is the earliest the profile's
  // language is readable at all.
  useHydrateLocaleFromProfile()
  // Session-scoped orientation policy (#701): best-effort portrait lock while a
  // Session is live. Mounted here so it survives WorkoutPage unmounts.
  useSessionOrientationGuard()
  // Excludes time with the app hidden/closed from the session duration (#655).
  useSessionVisibilityAutoPause()
  // Orphan-session self-heal (#568): close sessions whose finish never landed.
  // A recent one is offered as Resume / Finish instead (#571).
  const { recentOrphan, resume, finish, dismiss } = useOrphanSessionClose()
  // Orphan onboarding-thread self-heal (#741): abandon the user's stale/left
  // threads at app open, so they can't be resumed as a ghost chat.
  useOrphanThreadClose()
  const { pathname } = useLocation()
  const hideSessionChrome = pathname.startsWith("/cycle-summary")

  return (
    <AchievementRealtimeProvider>
      {/* Viewport-locked: header is a sibling of <main>, not a sticky overlay.
          Body-scroll + sticky was cropping the session ExerciseStrip (#472). */}
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        <header className="flex shrink-0 items-center justify-between bg-background px-4 pb-2 pt-[calc(1rem+env(safe-area-inset-top))]">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDrawerOpen(true)}
              className="text-2xl text-muted-foreground"
              aria-label={t("openMenu")}
            >
              ☰
            </button>
            {!hideSessionChrome && <SessionTimerChip />}
            {!hideSessionChrome && <FinishSessionButton />}
          </div>
          <div className="flex items-center gap-2">
            {!hideSessionChrome && <RestTimerPill />}
            <SyncStatusChip />
          </div>
        </header>

        <SideDrawer />
        <InstallBanner />
        <AchievementUnlockOverlay />
        <OrphanSessionPrompt
          orphan={recentOrphan}
          onResume={resume}
          onFinish={finish}
          onDismiss={dismiss}
        />

        <main className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto scrollbar-thin pb-[env(safe-area-inset-bottom)]">
          {/* Column is centered; scrolling stays on full-bleed <main> so the
              bar sits on the viewport edge, not inset at max-w-5xl. */}
          <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col">
            {/* Single Suspense boundary for all lazy routes nested under AppShell.
                Keeps header + side drawer + chips stable while the next chunk
                downloads (`RouteSkeleton` only swaps inside `<main>`). */}
            <Suspense fallback={<RouteSkeleton />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </AchievementRealtimeProvider>
  )
}
