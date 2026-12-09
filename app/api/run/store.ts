import { neon } from '@neondatabase/serverless';
import type { Draft, EventBrief, Plan } from '../../planning';

export type Review = { approved: boolean; issues: string[]; risks: string[] };
export type Stage = 'mastermind' | 'workhorse' | 'review' | 'revision' | 'final_review' | 'complete';
export type Run = {
  id: string; brief: EventBrief; stage: Stage;
  plan: Plan | null; draft: Draft | null; review: Review | null;
  revision: Draft | null; final_review: Review | null; error: string | null;
  guest_count: number | null; impact: unknown; guest_repair: { plan: Plan; draft: Draft; issues: string[] } | null; guest_review: Review | null; guest_stage: string | null;
};

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  return neon(url);
}

export async function ensureSchema(sql: NonNullable<ReturnType<typeof database>>) {
  await sql`CREATE TABLE IF NOT EXISTS planner_runs (
    id uuid PRIMARY KEY,
    brief jsonb NOT NULL,
    stage text NOT NULL DEFAULT 'mastermind',
    plan jsonb, draft jsonb, review jsonb, revision jsonb, final_review jsonb,
    error text, lease_until timestamptz,
    guest_count integer, impact jsonb, guest_repair jsonb, guest_review jsonb, guest_stage text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`ALTER TABLE planner_runs ADD COLUMN IF NOT EXISTS guest_count integer,
    ADD COLUMN IF NOT EXISTS impact jsonb, ADD COLUMN IF NOT EXISTS guest_repair jsonb,
    ADD COLUMN IF NOT EXISTS guest_review jsonb, ADD COLUMN IF NOT EXISTS guest_stage text`;
}

export function publicRun(row: Record<string, unknown>): Run {
  return {
    id: String(row.id), brief: row.brief as EventBrief, stage: row.stage as Stage,
    plan: row.plan as Plan | null, draft: row.draft as Draft | null,
    review: row.review as Review | null, revision: row.revision as Draft | null,
    final_review: row.final_review as Review | null, error: row.error as string | null,
    guest_count: row.guest_count as number | null, impact: row.impact,
    guest_repair: row.guest_repair as Run['guest_repair'], guest_review: row.guest_review as Review | null, guest_stage: row.guest_stage as string | null,
  };
}

export function validRunId(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}
