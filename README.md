# Agent Trio Event Planner

A minimal Next.js and TypeScript event planner. Use Node.js 20.9 or newer.

- Install dependencies with `npm ci`.
- Run locally with `npm run dev` and open port 3000.
- Build for production with `npm run build`, then serve with `npm start`.
- With the app running, execute `python tests/test_planner.py` for the browser smoke test. Install Python Playwright and its Chromium browser first if they are not available. Set `PLANNER_URL` to test a different server.

The server-side Mastermind stage uses `GEMINI_API_KEY`. The default model is `gemini-3.5-flash-lite`; set `GEMINI_MODEL` to select another available model. Set it in the server environment and allow outbound HTTPS to `generativelanguage.googleapis.com`. Submitting the form sends the four event details to Gemini and displays planning tasks and assumptions below the summary.

After Mastermind succeeds, the form sends the event brief and plan to `POST /api/workhorse`. This second Gemini call drafts the event schedule, budget, and checklist. The server validates the draft and calculates each subtotal in paise. Fixed lines use quantity × unit cost. Per-guest lines also multiply by guest count. The Mastermind plan stays visible while Workhorse runs and if it fails; retrying Workhorse does not rerun Mastermind.

After Workhorse, Devil's Advocate checks the draft and the server independently checks overlaps, due dates, and budget. Workhorse revises once when issues are found; the revision receives a final review. A failed review keeps the draft visible and offers Retry review. Do not publish GEMINI_API_KEY to the browser.

## Judge demo

Create a College workshop for 100 guests with a ₹30,000 limit. After the reviewed plan appears, enter 120 in **What if guest count changes?** and choose **Preview cost without AI**. Fixed costs stay fixed, per-guest costs scale, and the exact budget shortfall appears. Choose **Repair plan with Workhorse** to update the planning tasks and draft for the new guest count, then get a final review. The preview needs no model call; repair and review do.

The schedule can identify a resource per activity. Two activities can overlap when both identify different resources; missing resource information is conservatively treated as a possible conflict. Fixed quantity lines can identify `guestCoverage` to flag too few items when attendance grows.


## Saved runs (optional database)

Set `DATABASE_URL` to a Neon Postgres connection string in the Vercel project's server-side environment variables. The app creates its single `planner_runs` table on the first run. With a database connected, `/api/run` creates a UUID run and the server controls Mastermind → Workhorse → review → at most one revision → final review. Each completed stage is saved. Failed stages can be resumed without repeating earlier Gemini calls, and the browser remembers the run ID for reloads. Concurrent stage requests use a short database lease.

Without `DATABASE_URL`, the existing Gemini-only browser workflow remains available; it keeps progress only until the page is reloaded. Guest-count previews, repairs, and their final reviews are stored with the run when the database is configured. Without a database, guest changes live only in the browser. The database path still needs a live test against a configured Neon instance. Database service setup is required for persistent history. Never commit the connection string or API key to GitHub.

