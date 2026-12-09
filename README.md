# Agent Trio Event Planner

A minimal Next.js and TypeScript event planner. Use Node.js 20.9 or newer.

- Install dependencies with `npm ci`.
- Run locally with `npm run dev` and open port 3000.
- Build for production with `npm run build`, then serve with `npm start`.
- With the app running, execute `python tests/test_planner.py` for the browser smoke test. It uses Python Playwright and Chromium, both supplied by the cloud environment. Set `PLANNER_URL` to test a different server.

The server-side Mastermind stage uses `GEMINI_API_KEY`. Set it in the server environment and allow outbound HTTPS to `generativelanguage.googleapis.com`. Submitting the form sends the four event details to Gemini and displays planning tasks and assumptions below the summary.
