import { randomUUID } from 'node:crypto';
import { isBrief } from '../validation';
import { database, ensureSchema, publicRun } from './store';

export async function POST(request: Request) {
  const brief = await request.json().catch(() => null);
  if (!isBrief(brief)) return Response.json({ error: 'Valid event details are required.' }, { status: 400 });
  const sql = database();
  if (!sql) return Response.json({ error: 'Persistent runs need DATABASE_URL.' }, { status: 503 });
  try {
    await ensureSchema(sql);
    const id = randomUUID();
    const rows = await sql`INSERT INTO planner_runs (id, brief) VALUES (${id}, ${JSON.stringify(brief)}::jsonb)
      RETURNING *`;
    return Response.json(publicRun(rows[0] as Record<string, unknown>), { status: 201 });
  } catch (error) {
    console.error('Could not create planner run:', error instanceof Error ? error.message : 'unknown');
    return Response.json({ error: 'Could not save this run. Try again.' }, { status: 503 });
  }
}
