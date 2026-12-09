import { eventTypes, type EventBrief, type Plan } from '../planning';

export function isBrief(value: Partial<EventBrief> | null): value is EventBrief {
  if (!value || !eventTypes.includes(value.type ?? '') || typeof value.date !== 'string'
      || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value.date)) return false;
  const date = new Date(value.date);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value.date
    && typeof value.budget === 'number' && value.budget > 0
    && value.budget <= Number.MAX_SAFE_INTEGER / 100 && /^\d+(\.\d{1,2})?$/.test(String(value.budget))
    && typeof value.guests === 'number' && Number.isSafeInteger(value.guests) && value.guests > 0;
}

function hasText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isPlan(value: Partial<Plan> | null): value is Plan {
  return !!value && Array.isArray(value.tasks) && value.tasks.length > 0
    && value.tasks.every(task => task && hasText(task.title) && hasText(task.detail))
    && Array.isArray(value.assumptions) && value.assumptions.every(hasText);
}
