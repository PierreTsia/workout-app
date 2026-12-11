/**
 * Window after which an Embedded Agent thread untouched by the user is
 * considered abandoned (#741). Shared by the client self-heal
 * (`useOrphanThreadClose`) and the onboarding resume probe
 * (`useOnboardingResume`), so both agree on what "stale" means.
 */
export const EMBEDDED_THREAD_STALENESS_MS = 7 * 24 * 60 * 60 * 1000
