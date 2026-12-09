'use client';

import { useState, type FormEvent } from 'react';

type EventBrief = { type: string; date: string; budget: number; guests: number };

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
const calendar = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

export default function Planner() {
  const [brief, setBrief] = useState<EventBrief | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBrief({
      type: String(data.get('type')),
      date: String(data.get('date')),
      budget: Number(data.get('budget')),
      guests: Number(data.get('guests')),
    });
  }

  return <main>
    <header><span className="mark" aria-hidden="true">✳</span> Agent Trio</header>
    <section className="planner">
      <h1>Event planner</h1>
      <form onSubmit={submit} onChange={() => setBrief(null)}>
        <label>Event type<select name="type" defaultValue="" required>
          <option value="" disabled>Select event type</option>
          {['Wedding', 'Birthday', 'Conference', 'Team gathering', 'Other'].map(type => <option key={type}>{type}</option>)}
        </select></label>
        <label>Event date<input type="date" name="date" required /></label>
        <label>Budget (₹)<input type="number" name="budget" placeholder="25,000" min="0.01" step="0.01" required /></label>
        <label>Guest count<input type="number" name="guests" placeholder="50" min="1" step="1" required /></label>
        <button>Create summary <span aria-hidden="true">→</span></button>
      </form>
      <div role="status" aria-live="polite">{brief && <article>
        <h2>Event summary</h2>
        <p>{brief.type} on {calendar.format(new Date(brief.date))} for {brief.guests.toLocaleString('en-IN')} {brief.guests === 1 ? 'guest' : 'guests'}, with a budget of {currency.format(brief.budget)}.</p>
      </article>}</div>
    </section>
  </main>;
}
