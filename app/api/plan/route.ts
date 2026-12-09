import { eventTypes, type EventBrief, type Plan } from '../../planning';

function isBrief(value: Partial<EventBrief> | null): value is EventBrief {
  if (!value || !eventTypes.includes(value.type ?? '') || typeof value.date !== 'string'
      || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value.date)) return false;
  const date = new Date(value.date);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value.date
    && typeof value.budget === 'number' && value.budget > 0
    && value.budget <= Number.MAX_SAFE_INTEGER / 100 && /^\d+(\.\d{1,2})?$/.test(String(value.budget))
    && typeof value.guests === 'number' && Number.isSafeInteger(value.guests) && value.guests > 0;
}

const stringField = { type: 'STRING' };
const schema = {
  type: 'OBJECT', required: ['tasks', 'assumptions'],
  properties: {
    tasks: { type: 'ARRAY', items: { type: 'OBJECT', required: ['title', 'detail'],
      properties: { title: stringField, detail: stringField } } },
    assumptions: { type: 'ARRAY', items: stringField },
  },
};

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlan(value: Partial<Plan> | null): value is Plan {
  return !!value && Array.isArray(value.tasks) && value.tasks.length > 0
    && value.tasks.every(task => task && hasText(task.title) && hasText(task.detail))
    && Array.isArray(value.assumptions) && value.assumptions.every(hasText);
}

export async function POST(request: Request) {
  const brief = await request.json().catch(() => null);
  if (!isBrief(brief)) return Response.json({ error: 'Enter a supported event type, valid date, positive rupee budget (up to two decimal places), and positive whole guest count.' }, { status: 400 });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: 'Mastermind needs a Gemini API key on the server.' }, { status: 503 });

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(120000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You run the Mastermind stage of an event planner. Provide practical planning tasks tailored to the event, date, guest count and total budget in Indian rupees. Keep the plan concise: give 4 to 6 tasks and list assumptions separately.' }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify({ type: brief.type, date: brief.date, guests: brief.guests, budget: brief.budget }) }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schema },
      }),
    });
    if (response.ok) {
      const candidate = (await response.json()).candidates?.[0];
      if (candidate?.finishReason === 'STOP') {
        const plan = JSON.parse(candidate.content.parts.filter((part: { thought?: boolean }) => !part.thought).map((part: { text?: string }) => part.text).join(''));
        if (isPlan(plan)) return Response.json(plan);
      }
    }
  } catch {
    // Transport failures and malformed model output share a retryable client message.
  }
  return Response.json({ error: 'Mastermind could not generate a plan. Please try again.' }, { status: 502 });
}
