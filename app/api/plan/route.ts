import { generate } from '../gemini';
import { isBrief, isPlan } from '../validation';

const stringField = { type: 'STRING' };
const schema = {
  type: 'OBJECT', required: ['tasks', 'assumptions'],
  properties: {
    tasks: { type: 'ARRAY', items: { type: 'OBJECT', required: ['title', 'detail'],
      properties: { title: stringField, detail: stringField } } },
    assumptions: { type: 'ARRAY', items: stringField },
  },
};

export async function POST(request: Request) {
  const brief = await request.json().catch(() => null);
  if (!isBrief(brief)) return Response.json({ error: 'Enter a supported event type, valid date, positive rupee budget (up to two decimal places), and positive whole guest count.' }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Mastermind needs a Gemini API key on the server.' }, { status: 503 });

  try {
    const plan = await generate(key, 'You run the Mastermind stage of an event planner. Provide practical planning tasks tailored to the event, date, guest count and total budget in Indian rupees. Keep the plan concise: give 4 to 6 tasks and list assumptions separately.', brief, { responseSchema: schema });
    if (isPlan(plan)) return Response.json(plan);
  } catch {
    // Transport failures and malformed model output share a retryable client message.
  }
  return Response.json({ error: 'Mastermind could not generate a plan. Please try again.' }, { status: 502 });
}
