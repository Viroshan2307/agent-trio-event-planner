import { z } from 'zod';
import { generate } from '../gemini';
import { isBrief, isPlan } from '../validation';
import { draftSchema, inspectDraft } from '../draft';

const instruction = 'As Workhorse, turn the original event brief and Mastermind plan into a concise operational draft. Schedule activities in chronological order on the event date, with local 24-hour HH:mm times. For each activity include a resource such as Main hall, Meeting room or Registration desk; activities may overlap only when their resources differ. Estimate costs in INR within budget. Fixed quantity means total units, per-guest quantity means units per person (normally 1). Unit cost has at most two decimal places. Mark any fixed-quantity food, seating or kit budget line that must cover every guest with guestCoverage: true; otherwise set guestCoverage: false. Provide checklist owners and ISO calendar due dates.';

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan)) {
    return Response.json({ error: 'A valid event brief and Mastermind plan are required.' }, { status: 400 });
  }
  const { brief, plan } = input;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Workhorse needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(draftSchema);
    delete jsonSchema.$schema;
    const result = await generate(key, instruction, { brief, plan }, { responseJsonSchema: jsonSchema });
    const inspected = inspectDraft(result, brief);
    if (!inspected.draft) throw new Error('Invalid draft');
    return Response.json(inspected.draft);
  } catch (error) {
    console.error('Workhorse draft failed:', error instanceof Error ? error.message : 'unknown error');
    return Response.json({ error: 'Workhorse could not produce a valid draft.' }, { status: 502 });
  }
}
