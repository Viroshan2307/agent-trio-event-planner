import { isBrief } from '../validation';
import { inspectDraft } from '../draft';

export async function POST(request: Request) {
  const input = await request.json().catch(() => null);
  if (!isBrief(input?.brief) || !Number.isSafeInteger(input?.guests) || input.guests < 1) {
    return Response.json({ error: 'A valid event and positive guest count are required.' }, { status: 400 });
  }
  const inspection = inspectDraft(input.draft, { ...input.brief, guests: input.guests });
  if (!inspection.draft) return Response.json({ error: 'A valid draft is required.' }, { status: 400 });
  const original = inspectDraft(input.draft, input.brief).draft;
  return Response.json({ draft: inspection.draft, issues: inspection.issues,
    addedGuests: input.guests - input.brief.guests,
    addedCost: Math.round((inspection.draft.total - (original?.total ?? 0)) * 100) / 100 });
}
