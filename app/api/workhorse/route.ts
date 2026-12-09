import { z } from 'zod';
import { generate } from '../gemini';
import { isBrief, isPlan } from '../validation';
import type { Draft } from '../../planning';

const text = z.string().trim().min(1);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const schema = z.object({
  schedule: z.array(z.object({ activity: text, start: time, end: time })).min(1),
  budget: z.array(z.object({
    item: text, pricing: z.enum(['fixed', 'per-guest']),
    quantity: z.int().positive(), unitCost: z.number().nonnegative(),
  })).min(1),
  checklist: z.array(z.object({ task: text, owner: text, dueDate: z.iso.date() })).min(1),
});

const instruction = 'As Workhorse, turn the original event brief and Mastermind plan into a concise operational draft. Schedule activities in chronological order on the event date, with local 24-hour HH:mm times. Estimate costs in INR within budget. Fixed quantity means total units, per-guest quantity means units per person (normally 1). Unit cost has at most two decimal places. Provide checklist owners and ISO calendar due dates.';

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !isPlan(input?.plan)) {
    return Response.json({ error: 'A valid event brief and Mastermind plan are required.' }, { status: 400 });
  }
  const { brief, plan } = input;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Workhorse needs a server API key.' }, { status: 503 });
  try {
    const jsonSchema = z.toJSONSchema(schema);
    delete jsonSchema.$schema;
    const result = schema.parse(await generate(key, instruction, { brief, plan }, { responseJsonSchema: jsonSchema }));
    for (const slot of result.schedule) {
      if (slot.end <= slot.start) throw new Error('Invalid schedule interval');
    }
    let totalPaise = 0;
    const budget = result.budget.map(line => {
      if (!/^\d+(\.\d{1,2})?$/.test(String(line.unitCost))) throw new Error('Invalid unit cost');
      const units = line.quantity * (line.pricing === 'per-guest' ? brief.guests : 1);
      const paise = Math.round(line.unitCost * 100) * units;
      totalPaise += paise;
      if (!Number.isSafeInteger(units) || !Number.isSafeInteger(totalPaise)) throw new Error('Budget exceeds numeric range');
      return { ...line, subtotal: paise / 100 };
    });
    const draft: Draft = { schedule: result.schedule, checklist: result.checklist, budget,
      total: totalPaise / 100, remaining: (Math.round(brief.budget * 100) - totalPaise) / 100 };
    return Response.json(draft);
  } catch {
    return Response.json({ error: 'Workhorse could not produce a valid draft.' }, { status: 502 });
  }
}
