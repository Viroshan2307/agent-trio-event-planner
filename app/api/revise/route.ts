import { z } from 'zod';
import { generate } from '../gemini';
import { draftSchema, inspectDraft } from '../draft';
import { isBrief, isPlan } from '../validation';

const instruction = `You are Workhorse revising an event plan after Devil's Advocate feedback. Correct the listed issues, especially schedule overlap, checklist deadlines and budget limits. Keep practical details, resource assignments, and guestCoverage fields. Times are local 24-hour HH:mm on the event date. Per-guest quantity is units per person, so the server multiplies that line by the guest count. Costs are INR with at most two decimals. Return the complete revised schedule, budget and checklist.`;
export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan) || !inspectDraft(input?.draft, input.brief).draft || !Array.isArray(input?.issues) || !input.issues.every((issue: unknown) => typeof issue === 'string')) return Response.json({ error: 'A draft and review issues are required.' }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Revision needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(draftSchema);
    delete jsonSchema.$schema;
    const revised = await generate(key, instruction, input, { responseJsonSchema: jsonSchema });
    const inspected = inspectDraft(revised, input.brief);
    if (inspected.draft) return Response.json(inspected.draft);
  } catch { /* Retain original draft when revision fails. */ }
  return Response.json({ error: 'Workhorse could not revise the draft. The original is still available.' }, { status: 502 });
}
