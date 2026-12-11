import { describe, it, expect } from "vitest"

/**
 * #741 — one-shot backfill of the orphan onboarding threads the lazy cleanup
 * never reached (the user left the AI flow and never reopened the app).
 *
 * Like the other arch tests, this proves the guards are *present*, not that the
 * migration is *correct* — applying it stays a human job.
 */
const migrationSources = import.meta.glob("../../supabase/migrations/*.sql", {
  query: "?raw",
  eager: true,
  import: "default",
}) as Record<string, string>

const stripComments = (sql: string) => sql.replace(/--[^\n]*/g, "")

const migration = Object.entries(migrationSources).find(([path]) =>
  path.includes("backfill_orphan_onboarding_threads"),
)

const sql = stripComments(migration?.[1] ?? "")
  .replace(/\s+/g, " ")
  .toLowerCase()

describe("backfill_orphan_onboarding_threads migration", () => {
  it("targets the embedded_agent_threads table", () => {
    expect(sql).toContain("update public.embedded_agent_threads")
  })

  it("flips active onboarding threads to abandoned and stamps abandoned_at", () => {
    expect(sql).toContain("set status = 'abandoned'")
    expect(sql).toContain("abandoned_at = now()")
    expect(sql).toContain("purpose = 'onboarding'")
    expect(sql).toContain("status in ('open', 'preview_ready')")
  })

  it("only touches threads untouched for over 7 days", () => {
    expect(sql).toContain("updated_at < now() - interval '7 days'")
  })
})
