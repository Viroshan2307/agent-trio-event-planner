export const eventTypes = ['Wedding', 'Birthday', 'Conference', 'College workshop', 'Team gathering', 'Other'];
export type EventBrief = { type: string; date: string; budget: number; guests: number };
export type Plan = { tasks: { title: string; detail: string }[]; assumptions: string[] };
