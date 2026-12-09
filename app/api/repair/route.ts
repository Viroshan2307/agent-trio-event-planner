import { z } from 'zod';
import { generate } from '../gemini';
import { draftSchema, inspectDraft } from '../draft';
import { isBrief, isPlan } from '../validation';

const text = z.string().trim().min(1);
const repairedSchema = z.object({
  plan: z.object({ tasks: z.array(z.object({ title: text, detail: text })).min(1), assumptions: z.array(text) }),
  draft: draftSchema,
});
const instruction = `You are Workhorse repairing an existing event plan because the guest count changed. The supplied Mastermind tasks and assumptions refer to the OLD guest count and must be rewritten for the NEW guest count. Return a JSON object with BOTH a complete updated plan (tasks and assumptions) and a complete repaired draft (schedule, budget, checklist). Update venue capacity, materials, certificates, food, registration and any numbers referring to attendees. Keep the date and budget fixed. Adjust quantities, guestCoverage and schedule resources where needed. Per-guest quantity means units per person; the server multiplies it by guest count. If the budget cannot be met without essential guest coverage, show the real shortfall instead of hiding it.`;
export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan) || !inspectDraft(input?.draft, input.brief).draft || !Array.isArray(input?.issues) || !input.issues.every((issue: unknown) => typeof issue === 'string')) return Response.json({ error: 'Valid event details, draft and issues are required.' }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Repair needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(repairedSchema);
    delete jsonSchema.$schema;
    const repaired = repairedSchema.parse(await generate(key, instruction, input, { responseJsonSchema: jsonSchema }));
    const result = inspectDraft(repaired.draft, input.brief);
    if (result.draft) return Response.json({ plan: repaired.plan, draft: result.draft, issues: result.issues });
  } catch (error) {
    console.error('Guest-count repair failed:', error instanceof Error ? error.message : 'unknown error');
  }
  return Response.json({ error: 'Repair failed. The earlier plan remains available.' }, { status: 502 });
}
