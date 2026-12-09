import { z } from 'zod';
import type { Draft, EventBrief } from '../planning';

const text = z.string().trim().min(1);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const draftSchema = z.object({
  schedule: z.array(z.object({ activity: text, start: time, end: time })).min(1),
  budget: z.array(z.object({ item: text, pricing: z.enum(['fixed', 'per-guest']), quantity: z.int().positive(), unitCost: z.number().nonnegative() })).min(1),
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
    if (index && slot.start < schedule[index - 1].end) issues.push(`Schedule: ${slot.activity} overlaps ${schedule[index - 1].activity}.`);
  });
  result.checklist.forEach(item => { if (item.dueDate > brief.date) issues.push(`Checklist: ${item.task} is due after the event.`); });
  let totalPaise = 0;
  const budget = result.budget.map(line => {
    if (!/^\d+(\.\d{1,2})?$/.test(String(line.unitCost))) issues.push(`Budget: ${line.item} has an invalid unit cost.`);
    const units = line.quantity * (line.pricing === 'per-guest' ? brief.guests : 1);
    const paise = Math.round(line.unitCost * 100) * units;
    totalPaise += paise;
    if (!Number.isSafeInteger(units) || !Number.isSafeInteger(totalPaise)) issues.push('Budget exceeds the supported numeric range.');
    return { ...line, subtotal: paise / 100 };
  });
  if (totalPaise > Math.round(brief.budget * 100)) issues.push('Budget exceeds the event limit.');
  const draft: Draft = { schedule: result.schedule, budget, checklist: result.checklist,
    total: totalPaise / 100, remaining: (Math.round(brief.budget * 100) - totalPaise) / 100 };
  return { valid: issues.length === 0, issues, draft };
}
