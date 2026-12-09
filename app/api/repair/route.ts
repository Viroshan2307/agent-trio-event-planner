import { z } from 'zod';
import { generate } from '../gemini';
import { draftSchema, inspectDraft } from '../draft';
import { isBrief, isPlan } from '../validation';

const instruction = `You are Workhorse repairing an existing event plan because the guest count changed. Keep the event date and budget fixed. Adjust quantities, guestCoverage and schedule resources where needed, respect the given guest count, and fix reviewer findings. Per-guest quantity is units per person, and its cost is multiplied by guest count by the server. If the budget cannot be met without losing essential guest coverage, keep the actual costs visible instead of hiding a shortfall. Return a complete revised draft as JSON.`;
export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan) || !inspectDraft(input?.draft, input.brief).draft || !Array.isArray(input?.issues) || !input.issues.every((issue: unknown) => typeof issue === 'string')) return Response.json({ error: 'Valid event details, draft and issues are required.' }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Repair needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(draftSchema);
    delete jsonSchema.$schema;
    const revised = await generate(key, instruction, input, { responseJsonSchema: jsonSchema });
    const result = inspectDraft(revised, input.brief);
    if (result.draft) return Response.json({ draft: result.draft, issues: result.issues });
  } catch { /* Keep the original visible when repair fails. */ }
  return Response.json({ error: 'Repair failed. The earlier plan remains available.' }, { status: 502 });
}
