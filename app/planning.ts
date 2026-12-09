export const eventTypes = ['Wedding', 'Birthday', 'Conference', 'College workshop', 'Team gathering', 'Other'];
export type EventBrief = { type: string; date: string; budget: number; guests: number };
export type Plan = { tasks: { title: string; detail: string }[]; assumptions: string[] };
export type Draft = {
  schedule: { activity: string; start: string; end: string; resource?: string }[];
  budget: { item: string; pricing: 'fixed' | 'per-guest'; quantity: number; unitCost: number; subtotal: number; guestCoverage?: boolean }[];
  total: number;
  remaining: number;
  checklist: { task: string; owner: string; dueDate: string }[];
};
