import { database, publicRun, validRunId, type Run, type Stage } from '../store';
import { POST as mastermind } from '../../plan/route';
import { POST as workhorse } from '../../workhorse/route';
import { POST as advocate } from '../../review/route';
import { POST as revision } from '../../revise/route';

const requestFor = (path: string, data: unknown) => new Request(`http://planner.local/api/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});

type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!validRunId(id)) return Response.json({ error: 'Unknown run.' }, { status: 404 });
  const sql = database();
  if (!sql) return Response.json({ error: 'Persistent runs need DATABASE_URL.' }, { status: 503 });
  try {
    const rows = await sql`SELECT * FROM planner_runs WHERE id = ${id}`;
    if (!rows.length) return Response.json({ error: 'Unknown run.' }, { status: 404 });
    return Response.json(publicRun(rows[0] as Record<string, unknown>));
  } catch {
    return Response.json({ error: 'Run history is unavailable.' }, { status: 503 });
  }
}

export async function POST(_request: Request, context: Context) {
  const { id } = await context.params;
  if (!validRunId(id)) return Response.json({ error: 'Unknown run.' }, { status: 404 });
  const sql = database();
  if (!sql) return Response.json({ error: 'Persistent runs need DATABASE_URL.' }, { status: 503 });
  let claimed = false;
  try {
    // A short lease prevents two simultaneous requests from running the same model stage.
    const rows = await sql`UPDATE planner_runs SET lease_until = now() + interval '3 minutes', error = NULL
      WHERE id = ${id} AND stage <> 'complete' AND (lease_until IS NULL OR lease_until < now())
      RETURNING *`;
    if (!rows.length) {
      const current = await sql`SELECT * FROM planner_runs WHERE id = ${id}`;
      if (!current.length) return Response.json({ error: 'Unknown run.' }, { status: 404 });
      return Response.json({ ...publicRun(current[0] as Record<string, unknown>), busy: current[0].stage !== 'complete' }, { status: current[0].stage === 'complete' ? 200 : 409 });
    }
    claimed = true;
    const run = publicRun(rows[0] as Record<string, unknown>);
    let response: Response;
    let next: Stage;
    switch (run.stage) {
      case 'mastermind':
        response = await mastermind(requestFor('plan', run.brief)); next = 'workhorse'; break;
      case 'workhorse':
        response = await workhorse(requestFor('workhorse', { brief: run.brief, plan: run.plan })); next = 'review'; break;
      case 'review':
        response = await advocate(requestFor('review', { brief: run.brief, plan: run.plan, draft: run.draft })); next = 'complete'; break;
      case 'revision':
        response = await revision(requestFor('revise', { brief: run.brief, plan: run.plan, draft: run.draft, issues: run.review?.issues })); next = 'final_review'; break;
      case 'final_review':
        response = await advocate(requestFor('review', { brief: run.brief, plan: run.plan, draft: run.revision })); next = 'complete'; break;
      default: return Response.json(run);
    }
    const result = await response.json();
    if (!response.ok) {
      await sql`UPDATE planner_runs SET lease_until = NULL, error = ${String(result.error || 'Stage failed.')} WHERE id = ${id}`;
      return Response.json({ ...run, error: result.error || 'Stage failed.' }, { status: response.status });
    }
    if (run.stage === 'review' && !result.approved && result.issues?.length) next = 'revision';
    const value = JSON.stringify(result);
    const updated = await sql`UPDATE planner_runs SET stage = ${next}, lease_until = NULL, error = NULL,
      plan = CASE WHEN ${run.stage} = 'mastermind' THEN ${value}::jsonb ELSE plan END,
      draft = CASE WHEN ${run.stage} = 'workhorse' THEN ${value}::jsonb ELSE draft END,
      review = CASE WHEN ${run.stage} = 'review' THEN ${value}::jsonb ELSE review END,
      revision = CASE WHEN ${run.stage} = 'revision' THEN ${value}::jsonb ELSE revision END,
      final_review = CASE WHEN ${run.stage} = 'final_review' THEN ${value}::jsonb ELSE final_review END
      WHERE id = ${id} AND stage = ${run.stage}
      RETURNING *`;
    if (!updated.length) throw new Error('Run stage moved unexpectedly');
    return Response.json(publicRun(updated[0] as Record<string, unknown>));
  } catch (error) {
    console.error('Planner run failed:', error instanceof Error ? error.message : 'unknown');
    if (claimed) await sql`UPDATE planner_runs SET lease_until = NULL, error = 'Stage failed. Please retry.' WHERE id = ${id}`.catch(() => {});
    return Response.json({ error: 'Could not advance this run. Retry the stage.' }, { status: 502 });
  }
}
