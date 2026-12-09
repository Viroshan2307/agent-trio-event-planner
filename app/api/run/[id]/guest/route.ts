import { database, publicRun, validRunId } from '../../store';
import { POST as preview } from '../../../impact/route';
import { POST as repair } from '../../../repair/route';
import { POST as review } from '../../../review/route';

type Context = { params: Promise<{ id: string }> };
const requestFor = (path: string, data: unknown) => new Request(`http://planner.local/api/${path}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
});
export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const input = await request.json().catch(() => null);
  if (!validRunId(id) || !['preview', 'repair', 'review'].includes(input?.action)) return Response.json({ error: 'Invalid guest-count action.' }, { status: 400 });
  const sql = database();
  if (!sql) return Response.json({ error: 'Persistent runs need DATABASE_URL.' }, { status: 503 });
  let claimed = false;
  try {
    if (input.action === 'preview') {
      if (!Number.isSafeInteger(input.guests) || input.guests < 1) return Response.json({ error: 'Enter a positive whole guest count.' }, { status: 400 });
      const rows = await sql`SELECT * FROM planner_runs WHERE id = ${id} AND stage = 'complete'`;
      if (!rows.length) return Response.json({ error: 'Complete the original plan first.' }, { status: 409 });
      const run = publicRun(rows[0] as Record<string, unknown>);
      const result = await preview(requestFor('impact', { brief: run.brief, draft: run.revision || run.draft, guests: input.guests }));
      const impact = await result.json();
      if (!result.ok) return Response.json(impact, { status: result.status });
      const updated = await sql`UPDATE planner_runs SET guest_count = ${input.guests}, impact = ${JSON.stringify(impact)}::jsonb,
        guest_repair = NULL, guest_review = NULL, guest_stage = 'previewed'
        WHERE id = ${id} AND stage = 'complete' AND (lease_until IS NULL OR lease_until < now()) RETURNING *`;
      if (!updated.length) return Response.json({ error: 'A stage is already running. Retry shortly.' }, { status: 409 });
      return Response.json(publicRun(updated[0] as Record<string, unknown>));
    }
    const expected = input.action === 'repair' ? 'previewed' : 'review_pending';
    const rows = await sql`UPDATE planner_runs SET lease_until = now() + interval '3 minutes'
      WHERE id = ${id} AND stage = 'complete' AND guest_stage = ${expected}
      AND (lease_until IS NULL OR lease_until < now()) RETURNING *`;
    if (!rows.length) return Response.json({ error: 'Finish the previous guest-count stage or wait for it to finish.' }, { status: 409 });
    claimed = true;
    const run = publicRun(rows[0] as Record<string, unknown>);
    const newBrief = { ...run.brief, guests: run.guest_count! };
    const result = input.action === 'repair'
      ? await repair(requestFor('repair', { brief: newBrief, plan: run.plan, draft: (run.impact as { draft: unknown }).draft, issues: (run.impact as { issues: unknown }).issues }))
      : await review(requestFor('review', { brief: newBrief, plan: run.guest_repair?.plan, draft: run.guest_repair?.draft }));
    const value = await result.json();
    if (!result.ok) {
      await sql`UPDATE planner_runs SET lease_until = NULL, error = ${String(value.error || 'Guest-count stage failed.')} WHERE id = ${id}`;
      return Response.json({ error: value.error || 'Guest-count stage failed. Retry this stage.' }, { status: result.status });
    }
    const next = input.action === 'repair' ? 'review_pending' : 'complete';
    const serialized = JSON.stringify(value);
    const updated = await sql`UPDATE planner_runs SET guest_stage = ${next}, lease_until = NULL, error = NULL,
      guest_repair = CASE WHEN ${input.action} = 'repair' THEN ${serialized}::jsonb ELSE guest_repair END,
      guest_review = CASE WHEN ${input.action} = 'review' THEN ${serialized}::jsonb ELSE guest_review END
      WHERE id = ${id} AND guest_stage = ${expected} RETURNING *`;
    return Response.json(publicRun(updated[0] as Record<string, unknown>));
  } catch (error) {
    console.error('Guest-count stage failed:', error instanceof Error ? error.message : 'unknown');
    if (claimed) await sql`UPDATE planner_runs SET lease_until = NULL WHERE id = ${id}`.catch(() => {});
    return Response.json({ error: 'Guest-count stage failed. Retry this stage.' }, { status: 502 });
  }
}
