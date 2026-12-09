# Agent Trio Event Planner

A minimal Next.js and TypeScript event planner. Use Node.js 20.9 or newer.

- Install dependencies with `npm ci`.
- Run locally with `npm run dev` and open port 3000.
- Build for production with `npm run build`, then serve with `npm start`.
- With the app running, execute `python tests/test_planner.py` for the browser smoke test. It uses Python Playwright and Chromium, both supplied by the cloud environment. Set `PLANNER_URL` to test a different server.

The server-side Mastermind stage uses `GEMINI_API_KEY`. The default model is `gemini-3.5-flash-lite`; set `GEMINI_MODEL` to select another available model. Set it in the server environment and allow outbound HTTPS to `generativelanguage.googleapis.com`. Submitting the form sends the four event details to Gemini and displays planning tasks and assumptions below the summary.

After Mastermind succeeds, the form sends the event brief and plan to `POST /api/workhorse`. This second Gemini call drafts the event schedule, budget, and checklist. The server validates the draft and calculates each subtotal in paise. Fixed lines use quantity × unit cost. Per-guest lines also multiply by guest count. The Mastermind plan stays visible while Workhorse runs and if it fails; retrying Workhorse does not rerun Mastermind.

After Workhorse, Devil's Advocate checks the draft and the server independently checks overlaps, due dates, and budget. Workhorse revises once when issues are found; the revision receives a final review. A failed review keeps the draft visible and offers Retry review. Do not publish GEMINI_API_KEY to the browser.

## Judge demo

Create a College workshop for 100 guests with a ₹30,000 limit. After the reviewed plan appears, enter 120 in **What if guest count changes?** and choose **Preview cost without AI**. Fixed costs stay fixed, per-guest costs scale, and the exact budget shortfall appears. Choose **Repair plan with Workhorse** to update the planning tasks and draft for the new guest count, then get a final review. The preview needs no model call; repair and review do.

The schedule can identify a resource per activity. Two activities can overlap when both identify different resources; missing resource information is conservatively treated as a possible conflict. Fixed quantity lines can identify `guestCoverage` to flag too few items when attendance grows.

Optional server-only `GROQ_API_KEY` enables a backup request when Gemini fails. The backup defaults to `openai/gpt-oss-20b` and can be changed with `GROQ_MODEL`. Its responses still pass the application validators; a live Groq test is required before claiming failover is operational.

The workflow currently lives in the browser and does not save run IDs or revision history to a database. Do not describe those planned features as implemented.
