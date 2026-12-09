# Agent Trio Event Planner

A minimal Next.js and TypeScript event planner. Use Node.js 20.9 or newer.

- Install dependencies with `npm ci`.
- Run locally with `npm run dev` and open port 3000.
- Build for production with `npm run build`, then serve with `npm start`.
- With the app running, execute `python tests/test_planner.py` for the browser smoke test. It uses Python Playwright and Chromium, both supplied by the cloud environment. Set `PLANNER_URL` to test a different server.

The server-side Mastermind stage uses `GEMINI_API_KEY`. Set it in the server environment and allow outbound HTTPS to `generativelanguage.googleapis.com`. Submitting the form sends the four event details to Gemini and displays planning tasks and assumptions below the summary.

After Mastermind succeeds, the form sends the event brief and plan to `POST /api/workhorse`. This second Gemini call drafts the event schedule, budget, and checklist. The server validates the draft and calculates each subtotal in paise. Fixed lines use quantity × unit cost. Per-guest lines also multiply by guest count. The Mastermind plan stays visible while Workhorse runs and if it fails.

After Workhorse, Devil's Advocate checks the draft and the server independently checks overlaps, due dates, and budget. Workhorse revises once when issues are found; the revision receives a final review. A failed review keeps the draft visible and offers Retry review. Do not publish GEMINI_API_KEY to the browser.
