'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { eventTypes, type Draft, type EventBrief, type Plan } from './planning';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const calendar = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

export default function Planner() {
  const [brief, setBrief] = useState<EventBrief | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [guestStage, setGuestStage] = useState<string | null>(null);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<{ approved: boolean; issues: string[]; risks: string[] } | null>(null);
  const [revision, setRevision] = useState<Draft | null>(null);
  const [message, setMessage] = useState('');
  const [whatIfGuests, setWhatIfGuests] = useState('');
  const [impact, setImpact] = useState<{ draft: Draft; issues: string[]; addedGuests: number; addedCost: number } | null>(null);
  const [repair, setRepair] = useState<{ plan: Plan; draft: Draft; issues: string[] } | null>(null);
  const [impactMessage, setImpactMessage] = useState('');
  const [repairReview, setRepairReview] = useState<{ approved: boolean; issues: string[]; risks: string[] } | null>(null);
  const pending = useRef<AbortController | null>(null);

  function clear() {
    pending.current?.abort();
    setBrief(null);
    setRunId(null); setGuestStage(null);
    window.localStorage.removeItem('agent-trio-run');
    setPlan(null);
    setDraft(null);
    setReview(null);
    setRevision(null);
    setMessage('');
    setWhatIfGuests(''); setImpact(null); setRepair(null); setRepairReview(null); setImpactMessage('');
  }

  useEffect(() => {
    const savedId = window.localStorage.getItem('agent-trio-run');
    if (!savedId) return;
    fetch(`/api/run/${savedId}`).then(response => response.ok ? response.json() : null).then(saved => {
      if (!saved) return;
      setRunId(saved.id); showRun(saved);
      setMessage((saved.error ? `${saved.error} Retry this stage.` : null) || (saved.stage === 'complete' ? 'Saved run loaded.' : `Saved run ready to resume: ${saved.stage}.`));
    }).catch(() => {});
  }, []);

  function showRun(run: { brief: EventBrief; plan: Plan | null; draft: Draft | null;
    review: { approved: boolean; issues: string[]; risks: string[] } | null;
    revision: Draft | null; final_review: { approved: boolean; issues: string[]; risks: string[] } | null;
    guest_count?: number | null; impact?: { draft: Draft; issues: string[]; addedGuests: number; addedCost: number } | null;
    guest_repair?: { plan: Plan; draft: Draft; issues: string[] } | null;
    guest_review?: { approved: boolean; issues: string[]; risks: string[] } | null; guest_stage?: string | null }) {
    setBrief(run.brief); setPlan(run.plan); setDraft(run.draft);
    setReview(run.final_review || run.review); setRevision(run.revision);
    if (run.guest_count) setWhatIfGuests(String(run.guest_count));
    setImpact(run.impact || null); setRepair(run.guest_repair || null);
    setRepairReview(run.guest_review || null); setGuestStage(run.guest_stage || null);
  }

  async function advanceRun(id: string, controller: AbortController) {
    const labels: Record<string, string> = {
      mastermind: 'Mastermind is planning…', workhorse: 'Workhorse is drafting…',
      review: 'Devil’s Advocate is reviewing…', revision: 'Workhorse is revising…',
      final_review: 'Devil’s Advocate is checking the revision…',
    };
    try {
      for (let step = 0; step < 5; step++) {
        const response = await fetch(`/api/run/${id}`, { method: 'POST', signal: controller.signal });
        const run = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) { setMessage(`${run.error || 'Run paused.'} Retry this stage.`); return; }
        showRun(run);
        if (run.stage === 'complete') {
          const final = run.final_review || run.review;
          setMessage(final?.approved ? 'Review complete: plan approved.' : 'Review complete: unresolved issues are shown.');
          return;
        }
        setMessage(labels[run.stage] || 'Preparing the next stage…');
      }
    } catch { if (!controller.signal.aborted) setMessage('Run paused. Retry this stage.'); }
  }

  function retrySavedRun() {
    if (!runId) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setMessage('Resuming saved run…');
    advanceRun(runId, controller);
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
      const startResponse = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextBrief), signal: controller.signal });
      if (controller.signal.aborted) return;
      if (startResponse.ok) {
        const run = await startResponse.json();
        setRunId(run.id);
        window.localStorage.setItem('agent-trio-run', run.id);
        setMessage('Mastermind is planning…');
        await advanceRun(run.id, controller);
        return;
      }
      const startError = await startResponse.json();
      if (startResponse.status !== 503 || startError.error !== 'Persistent runs need DATABASE_URL.') {
        setMessage(startError.error || 'Could not save the run.');
        return;
      }
      setMessage('Preparing a temporary plan…');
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

  async function retryWorkhorse() {
    if (!brief || !plan) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setMessage('Retrying the Workhorse draft…');
    try {
      const response = await fetch('/api/workhorse', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief, plan }), signal: controller.signal });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) { setMessage(result.error || 'Workhorse retry failed.'); return; }
      setDraft(result);
      setMessage('Devil’s Advocate is reviewing…');
      await runReview(brief, plan, result, controller);
    } catch { if (!controller.signal.aborted) setMessage('Workhorse retry could not finish.'); }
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

  async function previewImpact() {
    if (!brief || !draft || !plan) return;
    const newGuests = Number(whatIfGuests);
    if (!Number.isSafeInteger(newGuests) || newGuests < 1) { setImpactMessage('Enter a positive whole guest count.'); return; }
    setImpactMessage('Calculating guest impact…'); setImpact(null); setRepair(null); setRepairReview(null);
    try {
      const response = await fetch(runId ? `/api/run/${runId}/guest` : '/api/impact', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(runId ? { action: 'preview', guests: newGuests } : { brief, draft: revision || draft, guests: newGuests }) });
      const result = await response.json();
      if (!response.ok) { setImpactMessage(result.error); return; }
      if (runId) showRun(result);
      else setImpact(result);
      setImpactMessage('');
    } catch { setImpactMessage('Could not calculate the impact.'); }
  }

  async function repairImpact() {
    if (!brief || !plan || !impact) return;
    setImpactMessage(guestStage === 'review_pending' ? 'Devil’s Advocate is reviewing the repaired plan…' : 'Workhorse is repairing the plan…');
    try {
      if (runId) {
        let stage = guestStage;
        if (stage === 'previewed') {
          const response = await fetch(`/api/run/${runId}/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'repair' }) });
          const result = await response.json();
          if (!response.ok) { setImpactMessage(result.error); return; }
          showRun(result); stage = result.guest_stage;
        }
        if (stage === 'review_pending') {
          setImpactMessage('Devil’s Advocate is reviewing the repaired plan…');
          const response = await fetch(`/api/run/${runId}/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review' }) });
          const result = await response.json();
          if (!response.ok) { setImpactMessage(result.error); return; }
          showRun(result);
          setImpactMessage(result.guest_review?.approved ? 'Repaired plan approved.' : 'Repaired plan still needs attention.');
        }
        return;
      }
      const newBrief = { ...brief, guests: Number(whatIfGuests) };
      const response = await fetch('/api/repair', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: newBrief, plan, draft: impact.draft, issues: impact.issues }) });
      const result = await response.json();
      if (!response.ok) { setImpactMessage(result.error); return; }
      setRepair(result);
      setImpactMessage('Devil’s Advocate is reviewing the repaired plan…');
      const reviewResponse = await fetch('/api/review', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brief: newBrief, plan: result.plan, draft: result.draft }) });
      const reviewed = await reviewResponse.json();
      if (!reviewResponse.ok) { setImpactMessage(reviewed.error || 'The repaired plan could not be reviewed.'); return; }
      setRepairReview(reviewed);
      setImpactMessage(reviewed.approved ? 'Repaired plan approved.' : 'Repaired plan still needs attention.');
    } catch { setImpactMessage('Repair could not finish. The cost preview is still available.'); }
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
      {runId && (message.includes('Retry this stage.') || message.includes('Saved run ready')) && <button type="button" onClick={retrySavedRun}>Resume saved run</button>}
      {plan && <article><h2>Mastermind plan</h2><h3>Planning tasks</h3>
        <ol>{plan.tasks.map((task, i) => <li key={i}><strong>{task.title}</strong> — {task.detail}</li>)}</ol>
        <h3>Assumptions</h3>
        {plan.assumptions.length ? <ul>{plan.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p>None listed.</p>}
      </article>}
      {!runId && plan && !draft && brief && <button type="button" onClick={retryWorkhorse}>Retry Workhorse from saved Mastermind plan</button>}
      {draft && <article><h2>Workhorse draft</h2>
        <h3>Schedule</h3>
        <ol>{draft.schedule.map((slot, i) => <li key={i}>{slot.start}–{slot.end} · {slot.activity}{slot.resource && ` · ${slot.resource}`}</li>)}</ol>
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
      {revision && <article><h2>Revised plan</h2><h3>Schedule</h3><ol>{revision.schedule.map((slot, i) => <li key={i}>{slot.start}–{slot.end} · {slot.activity}{slot.resource && ` · ${slot.resource}`}</li>)}</ol>
        <h3>Budget</h3><ul>{revision.budget.map((line, i) => <li key={i}>{line.item}: {currency.format(line.subtotal)}</li>)}</ul>
        <p>Total: {currency.format(revision.total)} · Remaining: {currency.format(revision.remaining)}</p>
        <h3>Checklist</h3><ul>{revision.checklist.map((item, i) => <li key={i}>{item.task} · {item.owner} · Due {item.dueDate}</li>)}</ul>
      </article>}
      {draft && brief && <article><h2>What if guest count changes?</h2>
        <label>New guest count<input type="number" min="1" step="1" value={whatIfGuests} onChange={event => { setWhatIfGuests(event.target.value); setImpact(null); setRepair(null); setRepairReview(null); }} /></label>
        <button type="button" onClick={previewImpact}>Preview cost without AI</button>
        {impact && <div><p>{impact.addedGuests >= 0 ? '+' : ''}{impact.addedGuests} guests · {impact.addedCost >= 0 ? '+' : ''}{currency.format(impact.addedCost)} estimated cost</p>
          <p>New total: {currency.format(impact.draft.total)} · {impact.draft.remaining < 0 ? `Over budget: ${currency.format(-impact.draft.remaining)}` : `Remaining: ${currency.format(impact.draft.remaining)}`}</p>
          {impact.issues.length > 0 && <ul>{impact.issues.map((item, i) => <li key={i}>{item}</li>)}</ul>}
          {guestStage !== 'complete' && <button type="button" onClick={repairImpact}>{guestStage === 'review_pending' ? 'Resume guest review' : 'Repair plan with Workhorse'}</button>}</div>}
        {impactMessage && <p role="status">{impactMessage}</p>}
        {repair && <div><h3>Updated planning tasks for {whatIfGuests} guests</h3><ol>{repair.plan.tasks.map((task, i) => <li key={i}><strong>{task.title}</strong> — {task.detail}</li>)}</ol><h3>Updated assumptions</h3><ul>{repair.plan.assumptions.map((item, i) => <li key={i}>{item}</li>)}</ul><h3>Repaired schedule</h3><ol>{repair.draft.schedule.map((slot, i) => <li key={i}>{slot.start}–{slot.end} · {slot.activity}{slot.resource && ` · ${slot.resource}`}</li>)}</ol>
          <h3>Repaired budget</h3><ul>{repair.draft.budget.map((line, i) => <li key={i}>{line.item}: {currency.format(line.subtotal)}</li>)}</ul>
          <p>Total: {currency.format(repair.draft.total)} · Remaining: {currency.format(repair.draft.remaining)}</p>
          <h3>Checklist</h3><ul>{repair.draft.checklist.map((item, i) => <li key={i}>{item.task} · {item.owner} · Due {item.dueDate}</li>)}</ul>
          {repairReview && <><h3>Final review: {repairReview.approved ? 'Approved' : 'Changes needed'}</h3>
            {repairReview.issues.length > 0 && <ul>{repairReview.issues.map((item, i) => <li key={i}>{item}</li>)}</ul>}
            {repairReview.risks.length > 0 && <ul>{repairReview.risks.map((item, i) => <li key={i}>Risk: {item}</li>)}</ul>}
          </>}
          {!repairReview && repair.issues.length > 0 && <><h3>Unresolved issues</h3><ul>{repair.issues.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
        </div>}
      </article>}
      {draft && plan && brief && <button type="button" onClick={() => { const controller = new AbortController(); pending.current = controller; setMessage('Devil’s Advocate is reviewing…'); runReview(brief, plan, revision || draft, controller, !!revision); }}>Retry review</button>}</div>
    </section>
  </main>;
}
