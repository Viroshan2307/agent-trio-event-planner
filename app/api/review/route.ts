import { z } from 'zod';
import { generate } from '../gemini';
import { isBrief, isPlan } from '../validation';
import { inspectDraft } from '../draft';

const reviewSchema = z.object({ approved: z.boolean(), issues: z.array(z.string().trim().min(1)), risks: z.array(z.string().trim().min(1)) });
const instruction = `You are the Devil's Advocate for an event planner. Check the draft for practical mistakes, schedule overlap, missing preparations, deadline problems, budget overruns and risks. The server computes every subtotal: fixed = quantity × unitCost; per-guest = quantity × unitCost × guests. A per-guest quantity of 1 is correct for one item per person. Do not claim the quantity must equal the total guest count or that the server multiplied twice when the subtotal matches this formula. The codeFindings and computed budget total below are authoritative for arithmetic. Focus on practical risks and actual issues, and approve only if the plan is usable. Return concise JSON.`;
export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan)) return Response.json({ error: 'Valid event details and a Mastermind plan are required.' }, { status: 400 });
  const inspection = inspectDraft(input.draft, input.brief);
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Review needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(reviewSchema);
    delete jsonSchema.$schema;
    const review = reviewSchema.parse(await generate(key, instruction, { ...input, codeFindings: inspection.issues, computedTotal: inspection.draft?.total, budgetRemaining: inspection.draft?.remaining }, { responseJsonSchema: jsonSchema }));
    const issues = [...inspection.issues, ...review.issues];
    return Response.json({ approved: inspection.valid && review.approved && issues.length === 0, issues, risks: review.risks });
  } catch {
    return Response.json({ error: 'Devil’s Advocate review failed. The draft remains available; retry the review.' }, { status: 502 });
  }
}
