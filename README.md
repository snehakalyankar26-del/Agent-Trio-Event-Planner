# Agent Trio: AI Event Planner

> **PromptWars × Syntax Squad Hackathon Submission** — Problem Statement: _"The Agent Trio (AI Event Planner)"_

Three collaborating AI agents (**Mastermind**, **Workhorse**, and **Devil's Advocate**) team up to turn raw event inputs into a clash-free, budget-reconciled, stress-tested, ready-to-use event plan.

- **Live Demo (Netlify):** https://agent-trio-syntax-squad.netlify.app
- **GitHub Repository:** https://github.com/snehakalyankar26-del/Agent-Trio-Event-Planner

---

## Why Three Agents?

A single AI prompt can draft an event plan quickly, but it frequently misses its own mistakes—budgets that don't add up to the total, overlapping stage timings, forgotten fire/noise permissions, or missing first-aid and weather plans. **Agent Trio** separates planning, execution, and adversarial auditing into three distinct LLM calls with strict Zod schema validation:

```mermaid
flowchart LR
  U["User Input Form\n(Type, Date, ₹ Budget, Guests)"] --> NF["Netlify Serverless Proxy\n(/api/plan-event)\nRate Limit + Zod + Injection Guard"]
  NF --> MM["1. Mastermind Agent\nBreaks job into 5-8 steps\nAssigns budget caps & time windows"]
  MM --> WH["2. Workhorse Agent\nExecutes independent steps\nin parallel via Promise.all"]
  WH --> DA{"3. Devil's Advocate\nAudits budget math, overlaps,\nessentials & capacity risks"}
  DA -- "Critical / Major issues\n(<= 3 rounds)" --> WH2["Workhorse Targeted Fix\nRevises ONLY flagged steps"]
  WH2 --> DA
  DA -- "Approved (or Round 3 cap)" --> VP["Verified Plan Output\nSchedule | Budget + Chart | Checklist | Agent Log"]
```

---

## Key Features

- **Strict Client + Server Validation (Zod):** Event type, date (today or later), INR budget (`> 0`), guests (`1–10,000`), plus optional venue type, start time, and sanitized special notes.
- **3 One-Click Demo Scenarios:**
  1. _College Tech Fest_ (500 guests, ₹2,00,000)
  2. _Birthday Party_ (25 guests, ₹15,000)
  3. _AI Hands-On Workshop_ (60 guests, ₹30,000)
- **Live Agent Activity Timeline:** Watch Mastermind, Workhorse, and Devil's Advocate collaborate round by round, including issues caught and sent back for fixes.
- **Verified Plan Tabs:**
  - **Schedule:** Clash-free time slots, owners, and locations.
  - **Budget:** Lazy-loaded interactive SVG donut + bar chart and reconciled ₹ INR table (`sum === totalBudget`).
  - **Checklist:** Interactive priority-filterable checkboxes with deadlines (`T-X days`).
  - **Agent Log:** Full **Risks & Fixes** ledger plus Mastermind's step blueprint.
- **Export Options:** Download formatted PDF (`jspdf` + `jspdf-autotable`, lazy-loaded), Print stylesheet, Copy as Text, and Copy as JSON.
- **Deterministic Demo / Fallback Mode:** Runs the full 3-agent loop deterministically when `LLM_API_KEY` is absent or an upstream API fails, ensuring zero blank screens.
- **Light & Dark Mode:** Persistent theme toggle with WCAG 2.1 AA contrast.

---

## Architecture & Folder Structure

```text
├── .github/workflows/ci.yml      # Lint, typecheck, format check, test coverage & build on push
├── netlify/functions/
│   ├── plan-event.ts             # Serverless proxy (rate limit, size cap, Zod, LLM calls)
│   ├── rateLimit.ts              # Per-IP in-memory sliding-bucket limiter
│   └── __tests__/plan-event.test.ts
├── src/
│   ├── agents/
│   │   ├── prompts.ts            # Isolated system/user prompts + <user_data> injection guards
│   │   ├── llmProvider.ts        # Gemini / Anthropic / OpenAI interface, 30s timeout + retry
│   │   ├── demoTemplates.ts      # Event templates & safeguard rules for demo/fallback mode
│   │   ├── demoEngine.ts         # Deterministic 3-agent demo/fallback builder
│   │   ├── planAssembler.ts      # Execution wave grouping, budget/schedule safety invariants
│   │   ├── orchestrator.ts       # Mastermind -> parallel Workhorse -> Devil's Advocate (max 3)
│   │   └── __tests__/
│   ├── components/
│   │   ├── tabs/                 # SchedulePanel, BudgetPanel, ChecklistPanel, AgentLogPanel, SeverityBadge
│   │   ├── Header.tsx            # Semantic header, skip link, mode badge, theme toggle
│   │   ├── DemoScenariosBar.tsx  # One-click hackathon demo scenarios
│   │   ├── FieldError.tsx        # Reusable ARIA inline validation message
│   │   ├── EventForm.tsx         # Accessible form with debounced Zod validation
│   │   ├── AgentTimeline.tsx     # Live collaboration timeline + aria-live announcer
│   │   ├── BudgetChart.tsx       # Code-split SVG donut + progressbar visualization
│   │   ├── PlanTabs.tsx          # WAI-ARIA tablist controller
│   │   ├── ExportToolbar.tsx     # Lazy PDF export, Print, Copy Text / JSON
│   │   ├── PlanSkeleton.tsx      # Loading skeleton state
│   │   ├── ErrorBanner.tsx       # Accessible error alert + Retry button
│   │   └── EmptyState.tsx        # Initial agent explainer cards
│   ├── hooks/                    # useEventPlanner, useTheme, useDebouncedValue
│   ├── lib/                      # schemas.ts, formValidation.ts, planChecks.ts, format.ts, cache.ts, exportPlan.ts
│   └── types/event.ts            # Strict TypeScript domain interfaces
├── netlify.toml                  # Build config, /api/* redirects, CSP & security headers
├── .env.example                  # Documented server-only env template
└── package.json
```

---

## How All 6 Judging Parameters Are Met

| Parameter                | Implementation Highlights                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Code Quality**      | Modular folder layout (`components`, `agents`, `lib`, `types`, `hooks`, `netlify/functions`), TypeScript `strict: true` with zero `any`, ESLint `--max-warnings 0`, Prettier formatting, JSDoc comments, and isolated prompts in `src/agents/prompts.ts`.                                                                                                                                                           |
| **B. Security**          | `LLM_API_KEY` stays strictly server-side in Netlify env vars; client never sees keys. Server-side Zod validation, `<user_data>` prompt-injection delimiters, zero `dangerouslySetInnerHTML`, 16 KB body limit, per-IP rate limiting (`429`), 30s timeout, generic client errors, CSP/HSTS/X-Frame-Options headers in `netlify.toml`, and `0` `npm audit` vulnerabilities.                                           |
| **C. Efficiency**        | Independent Workhorse steps execute concurrently via `Promise.all` waves; Devil's Advocate loop capped at 3 rounds and sends **only flagged steps** back; `max_tokens` + JSON-only responses; 30s timeout with exponential backoff; session cache keyed by input hash; code-split `BudgetChart` and lazy-loaded `jspdf`.                                                                                            |
| **D. Testing**           | Vitest + React Testing Library + `axe-core` suite covering Zod schemas, budget math, overlap detection, Devil's Advocate rules, mocked multi-round LLM loop, UI form/tabs/checklist, serverless rate limits/key safety, and edge cases (1 guest, 10,000 guests, low budget, past date, malformed JSON) plus GitHub Actions CI.                                                                                      |
| **E. Accessibility**     | WCAG 2.1 AA semantic landmarks, skip-to-content link, explicit `<label>` + `aria-describedby` errors, `aria-live="polite"` status updates, full WAI-ARIA keyboard tab navigation (`ArrowLeft`/`ArrowRight`/`Home`/`End`), icon + text severity badges, chart table equivalents, `prefers-reduced-motion` support, `44px` touch targets, and verified **0 violations (51 passes)** via real Chrome `axe-core` audit. |
| **F. Problem Alignment** | Exact required inputs (event type, date, budget, guests) + optionals; named Mastermind, Workhorse, and Devil's Advocate agents with visible revision loop; practical verified Schedule, Budget Split, Checklist, and Risks & Fixes log; 3 one-click demo scenarios.                                                                                                                                                 |

---

## Screenshots

### Verified Schedule & One-Click Demo Scenarios

![Agent Trio Verified Schedule](docs/screenshots/01-verified-schedule.png)

### Interactive Reconciled Budget Split & Chart

![Agent Trio Budget Chart](docs/screenshots/02-budget-chart.png)

### Devil's Advocate Risks & Fixes Log

![Agent Trio Devil's Advocate Audit Log](docs/screenshots/03-agent-log-risks.png)

### Accessible Dark Mode

![Agent Trio Dark Mode](docs/screenshots/04-dark-mode.png)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables (optional — Demo Mode works without an API key):**
   ```bash
   cp .env.example .env
   ```
   Edit `.env` with your server-side key:
   - `LLM_PROVIDER`: `gemini` | `anthropic` | `openai`
   - `LLM_API_KEY`: Your provider API key
   - `LLM_MODEL`: e.g. `gemini-2.5-flash` or `claude-3-5-haiku-latest`
3. **Run locally:**
   - Frontend-only (uses deterministic Demo Engine automatically): `npm run dev`
   - Full-stack with Netlify Functions: `npx netlify-cli dev`

---

## Tests & Quality Checks

```bash
npm run typecheck      # Strict TypeScript check
npm run lint           # ESLint (--max-warnings 0)
npm run format:check   # Prettier verification
npm run test:coverage  # Vitest unit, integration, component & function tests + coverage
npm run build          # Production bundle check
npm audit              # Zero known vulnerabilities
```

---

## Deployment Steps (GitHub + Netlify)

1. **Push to GitHub:**
   ```bash
   git remote add origin https://github.com/snehakalyankar26-del/Agent-Trio-Event-Planner.git
   git branch -M main
   git push -u origin main
   ```
2. **Connect to Netlify & Set Env Vars:**
   - Log in to [Netlify](https://app.netlify.com) -> **Add new site** -> **Import an existing project** -> select your GitHub repo.
   - Build settings are auto-detected from `netlify.toml` (`npm run build`, publish `dist`, functions `netlify/functions`).
   - Go to **Site configuration → Environment variables** and add:
     - `LLM_API_KEY` = `<your-gemini-or-anthropic-api-key>`
     - `LLM_MODEL` = `gemini-2.5-flash` (or `claude-3-5-haiku-latest`)
     - `LLM_PROVIDER` = `gemini` (or `anthropic`)
3. **Deploy via CLI (alternative):**
   ```bash
   npx netlify-cli login
   npx netlify-cli init
   npx netlify-cli env:set LLM_PROVIDER "gemini"
   npx netlify-cli env:set LLM_MODEL "gemini-2.5-flash"
   npx netlify-cli env:set LLM_API_KEY "<your_api_key>"
   npx netlify-cli deploy --prod
   ```
4. **Verify Live Site:**
   - Open https://agent-trio-syntax-squad.netlify.app, click **"College Tech Fest"**, confirm the Live Agent Activity timeline displays Mastermind → Workhorse → Devil's Advocate rounds, and test PDF download + Copy JSON.
