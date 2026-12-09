# Agent Trio — AI Event Planner

Plan an event with three AI roles that draft, check, and improve the result. Enter an event type, date, budget, and guest count to get a schedule, itemized budget, and checklist.

**[Open the live app](https://agent-trio-event-planner-two.vercel.app/)**

## Try it in four steps

1. Open the live app.
2. Choose an event type and enter its date, budget in rupees, and number of guests.
3. Select **Create plan**. Wait as the three roles build and review the plan.
4. Read the schedule, budget, checklist, and any issues that still need attention.

If a Gemini request fails, use the retry button shown in the app. AI output can vary, so check the final details before using a plan.

### Try the guest-count demo

Create a **College workshop** for **100 guests** with a **₹30,000** budget. When the draft appears, enter **120** under **What if guest count changes?** and select **Preview cost without AI**. The app recalculates per-guest costs and shows the new total and any budget shortfall. Select **Repair plan with Workhorse** to request an updated plan and review. The cost preview itself does not call Gemini; repair and review do.

## How it works

| Role | What it does |
| --- | --- |
| **Mastermind** | Breaks the event into planning tasks and lists assumptions. |
| **Workhorse** | Creates the schedule, itemized budget, and checklist. It can revise the draft once after review. |
| **Devil’s Advocate** | Looks for practical issues and risks and requests fixes. |

The server also calculates budget totals and checks dates and schedule conflicts. The reviewed plan may still show unresolved issues when one revision cannot solve everything.

## Run it on your computer

You need **Node.js 20.9 or newer** and a [Gemini API key](https://aistudio.google.com/apikey).

1. Download or clone this repository.
2. In the project folder, install dependencies:
   ```bash
   npm ci
   ```
3. Create a file named `.env.local` in the project folder and add:
   ```env
   GEMINI_API_KEY=your_key_here
   ```
4. Start the app:
   ```bash
   npm run dev
   ```
5. Open [http://localhost:3000](http://localhost:3000).

Keep your API key private. Do not put `.env.local` or your key in a GitHub commit. To check the production build locally, run `npm run build` and then `npm start`.

## Deploy on Vercel

Import this repository into Vercel as a **Next.js** project. Add `GEMINI_API_KEY` in the project's **Environment Variables**, then deploy. The key must be set on the server; it is never needed in the browser. The default model is `gemini-3.5-flash-lite`; `GEMINI_MODEL` can select another available Gemini model.

## Saved runs (optional)

The live demo works with Gemini alone. Without a database, plans stay in the current browser page and are lost on reload. If you later add a Neon Postgres `DATABASE_URL` as a server-side environment variable, the app can save completed stages and resume a run after a reload or failed stage. This database mode has not yet been tested with a live Neon connection. Never commit the database URL.

## Tech

Next.js, React, TypeScript, Gemini, and server-side validation. Neon Postgres is optional.
