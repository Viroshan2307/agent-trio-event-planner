import { z } from 'zod';
import type { Draft, EventBrief } from '../planning';

const text = z.string().trim().min(1);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const draftSchema = z.object({
  schedule: z.array(z.object({ activity: text, start: time, end: time, resource: text.optional() })).min(1),
  budget: z.array(z.object({ item: text, pricing: z.enum(['fixed', 'per-guest']), quantity: z.int().positive(), unitCost: z.number().nonnegative(), guestCoverage: z.boolean().optional() })).min(1),
  checklist: z.array(z.object({ task: text, owner: text, dueDate: z.iso.date() })).min(1),
});
export function inspectDraft(value: unknown, brief: EventBrief): { valid: boolean; issues: string[]; draft?: Draft } {
  const parsed = draftSchema.safeParse(value);
  if (!parsed.success) return { valid: false, issues: ['Draft is incomplete or has invalid fields.'] };
  const result = parsed.data;
  const issues: string[] = [];
  const schedule = [...result.schedule].sort((a, b) => a.start.localeCompare(b.start));
  schedule.forEach((slot, index) => {
    if (slot.end <= slot.start) issues.push(`Schedule: ${slot.activity} must end after it starts.`);
    for (const earlier of schedule.slice(0, index)) {
      if (slot.start >= earlier.end || slot.end <= earlier.start) continue;
      if (!slot.resource || !earlier.resource || slot.resource.toLowerCase() === earlier.resource.toLowerCase()) {
        issues.push(`Schedule: ${slot.activity} (${slot.start}–${slot.end}) overlaps ${earlier.activity} (${earlier.start}–${earlier.end})${slot.resource && earlier.resource ? ` in ${slot.resource}` : ''}.`);
      }
    }
  });
  result.checklist.forEach(item => { if (item.dueDate > brief.date) issues.push(`Checklist: ${item.task} is due ${item.dueDate}, after the event on ${brief.date}.`); });
  let totalPaise = 0;
  const budget = result.budget.map(line => {
    if (line.guestCoverage && line.pricing === 'fixed' && line.quantity < brief.guests) issues.push(`Guest coverage: ${line.item} covers ${line.quantity} of ${brief.guests} guests.`);
    if (!/^\d+(\.\d{1,2})?$/.test(String(line.unitCost))) issues.push(`Budget: ${line.item} has an invalid unit cost.`);
    const units = line.quantity * (line.pricing === 'per-guest' ? brief.guests : 1);
    const paise = Math.round(line.unitCost * 100) * units;
    totalPaise += paise;
    if (!Number.isSafeInteger(units) || !Number.isSafeInteger(totalPaise)) issues.push('Budget exceeds the supported numeric range.');
    return { ...line, subtotal: paise / 100 };
  });
  const limitPaise = Math.round(brief.budget * 100);
  if (totalPaise > limitPaise) issues.push(`Budget: ₹${(totalPaise / 100).toFixed(2)} exceeds ₹${(limitPaise / 100).toFixed(2)} by ₹${((totalPaise - limitPaise) / 100).toFixed(2)}.`);
  const draft: Draft = { schedule: result.schedule, budget, checklist: result.checklist,
    total: totalPaise / 100, remaining: (Math.round(brief.budget * 100) - totalPaise) / 100 };
  return { valid: issues.length === 0, issues, draft };
}
