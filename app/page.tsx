'use client';

import { useRef, useState, type FormEvent } from 'react';

import { eventTypes, type EventBrief, type Plan } from './planning';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const calendar = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

export default function Planner() {
  const [brief, setBrief] = useState<EventBrief | null>(null);

  const [plan, setPlan] = useState<Plan | null>(null);
  const [message, setMessage] = useState('');
  const pending = useRef<AbortController | null>(null);

  function clear() {
    pending.current?.abort();
    setBrief(null);
    setPlan(null);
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
      setMessage('');
    } catch {
      if (!controller.signal.aborted) setMessage('Could not reach the planner. Please try again.');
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
        <button>Create summary <span aria-hidden="true">→</span></button>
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
      </article>}</div>
    </section>
  </main>;
}
