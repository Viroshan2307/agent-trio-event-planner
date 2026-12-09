'use client';

import { useRef, useState, type FormEvent } from 'react';

import { eventTypes, type Draft, type EventBrief, type Plan } from './planning';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const calendar = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

export default function Planner() {
  const [brief, setBrief] = useState<EventBrief | null>(null);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<{ approved: boolean; issues: string[]; risks: string[] } | null>(null);
  const [revision, setRevision] = useState<Draft | null>(null);
  const [message, setMessage] = useState('');
  const pending = useRef<AbortController | null>(null);

  function clear() {
    pending.current?.abort();
    setBrief(null);
    setPlan(null);
    setDraft(null);
    setReview(null);
    setRevision(null);
    setMessage('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    clear();
    const nextBrief = {
      type: String(data.get('type')),
      date: String(data.get('date')),
      budget: Number(data.get('budget')),
      guests: Number(data.get('guests')),
    };
    setBrief(nextBrief);
    const controller = new AbortController();
    pending.current = controller;
    setMessage('Preparing your plan…');
    try {
      const response = await fetch('/api/plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextBrief), signal: controller.signal,
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setMessage(result.error);
        return;
      }
      setPlan(result);
      setMessage('Preparing the Workhorse draft…');
      const draftResponse = await fetch('/api/workhorse', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: nextBrief, plan: result }), signal: controller.signal,
      });
      const nextDraft = await draftResponse.json();
      if (controller.signal.aborted) return;
      if (!draftResponse.ok) {
        setMessage(nextDraft.error);
        return;
      }
      setDraft(nextDraft);
      setMessage('Devil’s Advocate is reviewing…');
      await runReview(nextBrief, result, nextDraft, controller);
    } catch {
      if (!controller.signal.aborted) setMessage('Could not reach the planner. Please try again.');
    }
  }

  async function runReview(nextBrief: EventBrief, nextPlan: Plan, currentDraft: Draft, controller: AbortController, revisedOnce = false) {
    try {
      const response = await fetch('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: nextBrief, plan: nextPlan, draft: currentDraft }), signal: controller.signal });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setMessage(result.error || 'Review failed.'); return; }
      setReview(result);
      if (revisedOnce) { setMessage(result.approved ? 'Review complete: revised plan approved.' : 'Review complete: revised plan still needs attention.'); return; }
      if (result.approved) { setMessage('Review complete: plan approved.'); return; }
      if (!result.issues.length) { setMessage('Review complete: needs manual attention.'); return; }
      setMessage('Workhorse is revising the draft…');
      const revisionResponse = await fetch('/api/revise', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: nextBrief, plan: nextPlan, draft: currentDraft, issues: result.issues }), signal: controller.signal });
      const revised = await revisionResponse.json();
      if (controller.signal.aborted) return;
      if (!revisionResponse.ok) { setMessage(revised.error || 'Revision failed.'); return; }
      setRevision(revised);
      setMessage('Devil’s Advocate is checking the revision…');
      await runReview(nextBrief, nextPlan, revised, controller, true);
    } catch {
      if (!controller.signal.aborted) setMessage('Review could not finish. The draft is still available; retry the review.');
    }
  }

  return <main>
    <header><span className="mark" aria-hidden="true">✳</span> Agent Trio</header>
    <section className="planner">
      <h1>Event planner</h1>
      <form onSubmit={submit} onChange={clear}>
        <label>Event type<select name="type" defaultValue="" required>
          <option value="" disabled>Select event type</option>
          {eventTypes.map(type => <option key={type}>{type}</option>)}
        </select></label>
        <label>Event date<input type="date" name="date" required /></label>
        <label>Budget (₹)<input type="number" name="budget" placeholder="25,000" min="0.01" step="0.01" required /></label>
        <label>Guest count<input type="number" name="guests" placeholder="50" min="1" step="1" required /></label>
        <button>Create plan <span aria-hidden="true">→</span></button>
      </form>
      <div role="status" aria-live="polite">{brief && <article>
        <h2>Event summary</h2>
        <p>{brief.type} on {calendar.format(new Date(brief.date))} for {brief.guests.toLocaleString('en-IN')} {brief.guests === 1 ? 'guest' : 'guests'}, with a budget of {currency.format(brief.budget)}.</p>
      </article>}
      {message && <p>{message}</p>}
      {plan && <article><h2>Mastermind plan</h2><h3>Planning tasks</h3>
        <ol>{plan.tasks.map((task, i) => <li key={i}><strong>{task.title}</strong> — {task.detail}</li>)}</ol>
        <h3>Assumptions</h3>
        {plan.assumptions.length ? <ul>{plan.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p>None listed.</p>}
      </article>}
      {draft && <article><h2>Workhorse draft</h2>
        <h3>Schedule</h3>
        <ol>{draft.schedule.map((slot, i) => <li key={i}>{slot.start}–{slot.end} · {slot.activity}</li>)}</ol>
        <h3>Itemized budget</h3>
        <ul>{draft.budget.map((line, i) => <li key={i}><strong>{line.item}</strong> · {line.pricing} · {line.quantity} × {currency.format(line.unitCost)}{line.pricing === 'per-guest' && brief && ` × ${brief.guests} guests`} = {currency.format(line.subtotal)}</li>)}</ul>
        <p>Total: {currency.format(draft.total)} · Remaining: {currency.format(draft.remaining)}</p>
        <h3>Checklist</h3>
        <ul>{draft.checklist.map((item, i) => <li key={i}><strong>{item.task}</strong> · {item.owner} · Due {item.dueDate}</li>)}</ul>
      </article>}
      {review && <article><h2>Devil’s Advocate review</h2><p>{review.approved ? 'Approved' : 'Changes requested'}</p>
        {review.issues.length > 0 && <><h3>Issues</h3><ul>{review.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></>}
        {review.risks.length > 0 && <><h3>Risks</h3><ul>{review.risks.map((risk, i) => <li key={i}>{risk}</li>)}</ul></>}
      </article>}
      {revision && <article><h2>Revised plan</h2><h3>Schedule</h3><ol>{revision.schedule.map((slot, i) => <li key={i}>{slot.start}–{slot.end} · {slot.activity}</li>)}</ol>
        <h3>Budget</h3><ul>{revision.budget.map((line, i) => <li key={i}>{line.item}: {currency.format(line.subtotal)}</li>)}</ul>
        <p>Total: {currency.format(revision.total)} · Remaining: {currency.format(revision.remaining)}</p>
        <h3>Checklist</h3><ul>{revision.checklist.map((item, i) => <li key={i}>{item.task} · {item.owner} · Due {item.dueDate}</li>)}</ul>
      </article>}
      {draft && plan && brief && <button type="button" onClick={() => { const controller = new AbortController(); pending.current = controller; setMessage('Devil’s Advocate is reviewing…'); runReview(brief, plan, revision || draft, controller); }}>Retry review</button>}</div>
    </section>
  </main>;
}
