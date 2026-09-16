# Master Build Prompt — AI Test Executor

> **What this is:** a single, self-contained specification prompt you paste into a coding agent
> (Claude Code, Cursor, Copilot, Codex, Aider, …) to have it build an **AI-driven, no-code UI test
> execution platform** from an empty directory.
>
> **How to use it:** fill in the placeholders in *Section 0*, paste the whole document as your first
> message, and then drive the agent phase by phase. The agent builds one module per turn and stops
> for your review.

---

## 0. Fill these in before you paste

| Placeholder | Meaning | Example |
|---|---|---|
| `{{PROJECT_NAME}}` | npm package / repo name | `ai-test-executor` |
| `{{RUNTIME}}` | Backend runtime + language | `Node.js 20 + TypeScript 5` |
| `{{WEB_FRAMEWORK}}` | HTTP framework | `Express 4` |
| `{{SPEC_FORMAT}}` | Human-readable test input format | `Gherkin (.feature)` |
| `{{BROWSER_DRIVER}}` | Browser automation backend, exposed over MCP | `Playwright MCP` |
| `{{LLM_PROVIDERS}}` | LLM providers to support behind one interface | `Anthropic, OpenAI, Azure OpenAI, Groq` |
| `{{DEFAULT_LLM}}` | Provider + model used by default | `Anthropic / claude-sonnet-5` |
| `{{PERSISTENCE}}` | Storage for runs and artifacts metadata | `MongoDB (in-memory fallback)` |
| `{{FRONTEND_STACK}}` | Console app stack | `React 19 + Vite + Tailwind + Zustand + React Query` |
| `{{AUTH_MODE}}` | How the API is protected | `API key header` |

> If a placeholder is left unfilled, use the example value and say so explicitly in your first reply.

---

## 1. Mission

Build **{{PROJECT_NAME}}**: a platform that turns plain-language test specifications into **live
browser executions**, with **no hand-written locators and no hand-written test code**.

The system must:

1. Accept a `{{SPEC_FORMAT}}` document describing scenarios in natural language.
2. Parse it into a structured feature → scenarios → steps tree.
3. Map each natural-language step to an **abstract UI action** (intent), independent of any selector.
4. Resolve each action's target to a **concrete locator** at runtime, using a live accessibility
   snapshot of the page taken through `{{BROWSER_DRIVER}}`.
5. When deterministic resolution fails, **fall back to an LLM** that reads the snapshot and proposes
   a locator, with a confidence score and reasoning.
6. Execute the resolved actions in a real browser through `{{BROWSER_DRIVER}}`.
7. When a step fails at runtime, run a bounded **self-healing loop**: re-snapshot → ask the LLM what
   changed → retry with the healed locator.
8. Emit **Playwright test code** for the run, so a passing no-code run can graduate into a committed
   spec file.
9. Collect artifacts — video, trace, screenshots, console logs, network logs — per run.
10. Expose every stage as an independent HTTP API, and ship a web console on top of those APIs.

**Design stance:** API-first. Every capability is an endpoint before it is a screen. The web console
is a *client* of the API and must have zero privileged access.

---

## 2. Non-negotiable architecture rules

Clean architecture, four layers, dependencies point inward only:

```
api  →  application  →  domain  ←  infrastructure
```

| Layer | May contain | May NOT contain |
|---|---|---|
| `domain/` | Models, value objects, repository **interfaces** | Any import from other layers. Zero external deps. No I/O. |
| `application/` | Use cases = orchestration. Pure where possible. | Direct HTTP, direct driver calls, direct DB calls. Talks to infrastructure only through domain interfaces. |
| `infrastructure/` | Driver clients, LLM clients, DB, logging, file I/O | Business rules. Decision-making. |
| `api/` | Routes, thin controllers, DTOs, validators | Business logic of any kind. A controller validates input, calls one use case, shapes the response. Nothing else. |

Hard rules the agent must never break:

- **One file, one responsibility.** Never collapse modules to save files.
- **One module per turn.** Do not generate the whole system in one response.
- **Every driver tool gets its own file** under `infrastructure/{{BROWSER_DRIVER}}/tools/`, with a
  shared `BaseTool` for retries, timeouts, logging and error translation.
- **Every external dependency sits behind an interface** (`ILlmClient`, `IMcpClient`,
  `I*Repository`) resolved by a factory. Adding a second LLM provider or a second MCP server must
  require **zero** changes in `application/` or `api/`.
- **No `any`.** Explicit interfaces on every boundary. JSDoc on every exported symbol.
- **Controllers never touch MCP or the LLM directly.**
- Secrets only from env. Never hardcode a key, a URL, or a tenant.

---

## 3. Folder structure (create exactly this)

```
{{PROJECT_NAME}}/
├─ .env.example .env.development .env.test .env.production
├─ package.json  tsconfig.json  .eslintrc  .gitignore
├─ config/
│  ├─ default.ts  development.ts  test.ts  production.ts
├─ logs/            # app.log, error.log, combined.log (gitignored)
├─ artifacts/       # per-run videos, traces, screenshots (gitignored)
├─ src/
│  ├─ core/
│  │  ├─ app.ts  server.ts  config.ts  env.ts  types.ts
│  │  ├─ errors/       AppError, ValidationError, NotFoundError,
│  │  │                ExternalServiceError, UnauthorizedError
│  │  ├─ middlewares/  errorHandler, requestLogger, validateRequest,
│  │  │                auth, rateLimiter
│  │  └─ utils/        retry.ts
│  ├─ api/
│  │  ├─ routes/       index, feature, mapping, execution, llm, mcp
│  │  ├─ controllers/  feature, mapping, execution, llm,
│  │  │                mcp/{{BROWSER_DRIVER}}.controller.ts
│  │  ├─ dto/          one file per domain area
│  │  └─ validators/   one file per domain area
│  ├─ application/
│  │  ├─ feature/      parse-feature, validate-feature-syntax
│  │  ├─ mapping/      map-single-step, map-scenario, check-step
│  │  ├─ locator/      resolve-locator, llm-resolve-locator
│  │  ├─ llm/          suggest-locator, generate-step-code,
│  │  │                generate-full-spec, heal-step
│  │  └─ execution/    test-orchestrator, end-to-end-flow,
│  │                   execution-context.service,
│  │                   concurrent-execution-manager,
│  │                   collect-artifacts
│  ├─ domain/
│  │  ├─ models/       Feature, Scenario, Step, MappedStep,
│  │  │                Locator, TestPlan
│  │  └─ repositories/ IFeatureRepository, ITestPlanRepository,
│  │                   ILocatorRepository, IExecutionResultRepository
│  ├─ infrastructure/
│  │  ├─ mcp/
│  │  │  ├─ common/    McpClient.interface, McpClientFactory
│  │  │  ├─ playwright/ client + tools/ (one file per tool)
│  │  │  └─ otherServers/   # future MCP servers plug in here
│  │  ├─ llm/
│  │  │  ├─ LlmClient.interface, LlmClientFactory
│  │  │  └─ providers/ BaseLlmClient + one file per provider
│  │  ├─ runner/       spec-writer, TestRunner, video-collector
│  │  ├─ persistence/  memory/, {{PERSISTENCE}}/, artifacts/
│  │  └─ logging/      logger.interface, winston.logger
│  └─ utils/
│     ├─ spec/         parser.ts          # {{SPEC_FORMAT}} parsing
│     ├─ mapping/      pattern-matcher.ts, synonyms.ts
│     └─ locator/      snapshot-parser.ts
├─ tests/
└─ web-app/           # Part B, see Section 9
```

**Do not deviate from this structure.** If you believe a file is missing, propose it and wait.

---

## 4. Domain model

Define these as typed models with factory functions and invariant guards. No classes with I/O.

```ts
Feature   { id, name, description, tags[], background?, scenarios[], sourceUri }
Scenario  { id, featureId, name, tags[], steps[], examples?, isOutline }
Step      { id, scenarioId, keyword: 'given'|'when'|'then'|'and'|'but',
            text, order, dataTable?, docString? }

MappedStep { id, stepId, actions: UIAction[], confidence, unmapped: boolean,
             rawText, mappingSource: 'pattern'|'synonym'|'llm' }

UIAction   { type: UIActionType, target?: TargetDescriptor, value?: string,
             assertion?: AssertionType, options?: ActionOptions, description }

UIActionType =
  navigate | click | type | fill | select | check | uncheck | hover | drag |
  scroll | wait | assert | screenshot | press | upload | download | clear |
  focus | blur

AssertionType =
  visible | hidden | enabled | disabled | checked | unchecked |
  containsText | equalsText | hasValue | hasCount | urlContains | titleIs

Locator   { strategy: LocatorStrategy, value, confidence: 'high'|'medium'|'low',
            source: 'snapshot'|'llm'|'cache'|'authored', rationale?, alternatives[] }

LocatorStrategy =
  testId | role | label | placeholder | text | altText | title |
  id | name | css | xpath | class | tag

TestPlan  { id, featureId, items: TestExecutionItem[], browserConfig,
            options, status, summary: ExecutionSummary, artifactsPath, timestamps }
```

**Locator strategy priority (resolution order — enforce this):**
`testId → role+accessibleName → label → placeholder → text → altText → title → id → name → css → xpath`

Rationale: prefer strategies that survive DOM refactors. `css` and `xpath` are last-resort and must
be flagged `confidence: 'low'` regardless of how they were produced.

---

## 5. Required HTTP API surface

All routes mounted under `/api`. Every route: validator → thin controller → one use case.

**Health**
- `GET /api/health` — status, uptime, driver reachability, LLM reachability.

**Feature parsing**
- `POST /api/feature/parse` — `{{SPEC_FORMAT}}` text → structured `Feature`.
- `POST /api/feature/validate-syntax` — errors with line/column, warnings, `isValid`.

**Step mapping**
- `POST /api/mapping/map-step` — one step → `MappedStep`.
- `POST /api/mapping/map-scenario` — whole scenario → ordered `MappedStep[]`.
- `POST /api/mapping/check-step` — dry-run: can this step be mapped? returns confidence + why not.

**Driver tools** (`/api/mcp/{{BROWSER_DRIVER}}/…`) — one endpoint per tool, each backed by its own
tool file:

| Group | Endpoints |
|---|---|
| Navigation | `navigate`, `navigate-back`, `navigate-forward` |
| Interaction | `click`, `type`, `press-key`, `select-option`, `hover`, `drag`, `file-upload`, `handle-dialog`, `resize`, `close` |
| Inspection | `snapshot` (accessibility tree), `take-screenshot`, `pdf-save`, `console-messages`, `network-requests` |
| Tabs | `tab-list`, `tab-new`, `tab-select`, `tab-close` |
| Automation | `wait-for`, `generate-test`, `batch-execute` |

`batch-execute` runs an ordered array of tool calls in one browser session and returns per-call
results — this is the hot path the orchestrator uses, not N round trips.

**LLM**
- `POST /api/llm/suggest-locator` — snapshot + intent → ranked `Locator[]` with rationale.
- `POST /api/llm/generate-step-code` — `MappedStep` + locator → a Playwright statement.
- `POST /api/llm/generate-full-spec` — `TestPlan` → a complete, runnable `.spec.ts`.
- `POST /api/llm/heal-step` — failed step + error + fresh snapshot → healing suggestions.

**Execution**
- `POST /api/execution/run` — spec text + `baseUrl` + `browserConfig` + `options` → `{ runId }`, async.
- `GET  /api/execution/status/:runId` — live status: per-step state, current action, healing events.
- `GET  /api/execution/result/:runId` — final summary + artifact URIs + generated code.
- `GET  /api/execution/artifacts/:runId/*` — stream a video / trace / screenshot.
- `POST /api/execution/retry-step` — re-run a single step against the live session.
- `POST /api/execution/cancel/:runId` — cooperative cancel.
- `GET  /api/execution/history` — paginated, filterable by status / date / feature.

---

## 6. The core pipeline

Implement `end-to-end-flow.usecase.ts` as an `EventEmitter` that runs:

```
parse → map → plan → [ per step: resolve → execute → (heal → retry) ] → collect → codegen
```

**6.1 Parse** — `{{SPEC_FORMAT}}` → `Feature`. Expand scenario outlines against their examples table
into concrete scenarios before planning. Reject with line/column errors, never with a stack trace.

**6.2 Map** — each `Step` → `UIAction[]`, in this order, stopping at the first confident hit:
1. **Pattern match** — a registry of regex patterns → action templates, e.g.
   `/^(?:I )?click(?: on)? (?:the )?"?(.+?)"?$/i → { type: 'click', target: $1 }`.
2. **Synonym normalisation** — a lexicon collapsing `tap|press|hit|select → click`,
   `enter|input|fill|type → type`, `should see|must see|is displayed → assert:visible`, etc.
   Normalise then re-run pattern matching.
3. **LLM mapping** — only if 1 and 2 fail. Ask for a strict JSON `UIAction[]`, validate against the
   schema, and mark `mappingSource: 'llm'` with reduced confidence.

An unmappable step is **not** a crash: mark `unmapped: true`, report it, and let the caller decide
whether to fail fast or skip.

**6.3 Resolve locator** — deterministic first, LLM second:
1. Take a fresh accessibility snapshot via the driver.
2. Parse the snapshot into a node tree (`role`, `name`, `ref`, `attributes`, `children`).
3. Infer likely roles from the action type (`click → button|link|menuitem`,
   `type → textbox|searchbox`, `select → combobox|listbox`).
4. Score candidates: exact name match > normalised match > prefix > contains > fuzzy.
   Weight by role match, visibility, and uniqueness. A unique exact role+name match wins outright.
5. Emit the highest-priority strategy that uniquely identifies the winner.
6. If nothing clears the confidence threshold, call `llm-resolve-locator`: send a **pruned,
   token-budgeted** snapshot plus the step intent, get ranked candidates back, verify each against
   the live page before accepting.
7. Cache accepted locators per `(baseUrl, stepText)` in `ILocatorRepository` and try the cache first
   on later runs — verify before trusting it.

**6.4 Execute** — dispatch the resolved action through the driver tool layer. Record for every step:
start/end time, action, locator used, locator source, result, error, screenshot ref.

**6.5 Heal** — on step failure, if `enableHealing` and attempts remain:
1. Re-snapshot the page.
2. Call `heal-step` with: step text, intent, failed locator, error message, before/after snapshots.
3. The LLM returns ranked suggestions with an analysis of what changed.
4. Retry with the top suggestion. Bound by `maxHealingAttempts` (default 2) with backoff.
5. Record a `HealingEvent` either way — success or exhaustion — so healing is auditable.
6. Never heal silently: a healed run is reported as `passed-with-healing`, not `passed`.

**6.6 Collect** — close the browser **before** organising artifacts (video files are not finalised
until the session ends), then sort into:

```
artifacts/{runId}/
├─ videos/       {itemId}.webm
├─ traces/       trace-{ts}.zip
├─ screenshots/  {itemId}-{final|failure}.png
└─ logs/         execution.log, console.json, network.json
```

**6.7 Codegen** — emit a runnable `.spec.ts` from the executed plan, using the locators that actually
worked, so a green no-code run can be committed as a conventional test.

**Concurrency** — `concurrent-execution-manager` runs N plans in parallel behind a semaphore
(`MAX_CONCURRENT_RUNS`), each with an isolated browser session and artifacts directory. One run's
crash must never touch another's.

---

## 7. Build order — one phase per turn, stop after each

| Phase | Deliverable | Done when |
|---|---|---|
| 0 | Scaffold: package.json, tsconfig, eslint, env loader, config loader, winston logger, Express bootstrap, error middleware | `GET /api/health` returns 200 |
| 1 | Domain models + repository interfaces | Compiles with zero imports from other layers |
| 2 | Infrastructure skeleton: MCP factory, driver client stub + empty tool files, LLM factory + provider stubs, in-memory repositories | Factories resolve by env var |
| 3 | Feature parsing: use cases, DTOs, validators, routes | `/api/feature/*` parses and reports syntax errors |
| 4 | Step mapping: synonyms, pattern matcher, three use cases, routes | `/api/mapping/*` maps a full scenario |
| 5 | Driver tools: real MCP client + every tool file + every endpoint | Each `/api/mcp/**` endpoint drives a real browser |
| 6 | Locator resolution: snapshot parser, scoring, deterministic resolver | Resolves a real page's elements without an LLM |
| 7 | LLM integration: real providers, suggest-locator, generate-step-code, heal-step, LLM fallback resolver | Fallback fires only when deterministic resolution fails |
| 8 | Execution: orchestrator, runner, status polling, artifact collection | `POST /api/execution/run` executes end to end and returns artifacts |
| 9 | End-to-end flow: healing loop, event stream, codegen | A scenario with a changed selector self-heals and the run is marked `passed-with-healing` |
| 10 | Hardening: request validation everywhere, rate limiting, retries with backoff, structured logs with `runId` correlation, auth middleware, concurrency | Load test: N concurrent runs, no cross-talk |
| 11 | Persistence: {{PERSISTENCE}} repositories behind the same interfaces, history endpoint | Swapping storage changes no use case |
| 12 | Tests: unit tests for pure logic, integration for each route group, one end-to-end smoke | `npm test` green; ≥80% on `application/` and `utils/` |

After every phase: print the files added, how to verify by hand, and **ask which module to build
next**. Never skip ahead.

---

## 8. Always / Never

**Always**
- Ask when context is missing rather than inventing a requirement.
- Generate the smallest useful unit and stop.
- Type every boundary; JSDoc every export.
- Keep `application/` functions pure where the work allows.
- Correlate every log line with `runId` / `stepId`.
- Translate external failures into typed `ExternalServiceError`s at the infrastructure edge.
- Treat LLM output as **untrusted**: validate against a schema, verify locators against the live
  page, and cap retries.
- Redact secrets, tokens and PII before anything reaches a log or an LLM prompt.

**Never**
- Collapse multiple modules into one file.
- Put business logic in a controller, or infrastructure calls in `domain/`.
- Call the MCP client or the LLM from a controller.
- Use `any`, or skip an interface "for now".
- Break the folder structure.
- Let an LLM-proposed locator reach execution unverified.
- Hardcode credentials, URLs, or environment-specific values.

---

## 9. Part B — the web console

Once the API is working (phase 8+), build `web-app/` in `{{FRONTEND_STACK}}`. Same discipline:
small single-responsibility components, no business logic in components, every backend call through
a service layer, types mirroring the backend DTOs.

```
web-app/src/
├─ types/       api, execution, feature, config
├─ config/      api.config, editor.config, defaults.config
├─ services/    api.client (interceptors, retry, error normalisation)
│               + one service per API group
├─ hooks/       useExecutionPolling, useFeatureValidation, useDebounce
├─ stores/      execution, editor, settings, notification   (Zustand)
├─ pages/       Dashboard, Editor, Execution, Results, History, Settings
├─ components/  ui/ (primitives), layout/, common/, feature/
└─ utils/       formatters, validators, storage
```

Screens:

1. **Dashboard** — run stats, recent executions, quick-run form.
2. **Editor** — Monaco with `{{SPEC_FORMAT}}` highlighting, debounced syntax validation against
   `/api/feature/validate-syntax`, a step preview showing the mapped actions per step, file import,
   localStorage drafts.
3. **Execution** — browser/LLM/retry configuration, live progress by polling
   `/api/execution/status/:runId`, per-step state, action log, healing events surfaced inline,
   cancel.
4. **Results** — pass/fail/heal summary, expandable scenario → step tree, video player, screenshot
   gallery, trace download, and the generated spec with copy-to-clipboard.
5. **History** — filterable, paginated table with bulk delete and re-run.
6. **Settings** — API base URL and key, default browser config, LLM provider and model, theme.

Requirements: light/dark themes, WCAG 2.1 AA, responsive from 360px up, an error boundary per page,
skeletons over spinners for known layouts, and no polling loop left running after unmount.

---

## 10. Configuration contract

```bash
# Server
NODE_ENV=development
PORT=3000
API_KEY=                      # {{AUTH_MODE}}
LOG_LEVEL=info

# LLM
LLM_PROVIDER=anthropic        # one of {{LLM_PROVIDERS}}
LLM_MODEL=                    # default: {{DEFAULT_LLM}}
LLM_API_KEY=
LLM_MAX_TOKENS=4096
LLM_TEMPERATURE=0.1           # low: this is extraction, not prose

# Driver
MCP_SERVER=playwright
BROWSER_TYPE=chromium
HEADLESS=true
VIEWPORT_WIDTH=1280
VIEWPORT_HEIGHT=720

# Execution
MAX_CONCURRENT_RUNS=3
STEP_TIMEOUT_MS=30000
MAX_HEALING_ATTEMPTS=2
ENABLE_HEALING=true
RECORD_VIDEO=false
TRACE_ENABLED=false
SCREENSHOT_ON_FAILURE=true
ARTIFACTS_DIR=./artifacts

# Persistence
DB_URI=
DB_NAME=
```

Config resolution order: `config/default.ts` → `config/{NODE_ENV}.ts` → environment variables.
Validate the merged config with a schema **at boot** and fail loudly on anything missing.

---

## 11. How to work with me

1. Confirm the placeholder values you are using, and flag any you had to guess.
2. Restate the architecture in five lines so I can catch a misread early.
3. Build **Phase 0** only. List the files, show how to verify, then stop.
4. Ask which module is next. Wait for my answer.
5. For each module: state the layer it belongs to, the interfaces it depends on, and the contract it
   exposes — before writing code.
6. If a requirement here conflicts with something you find in the codebase, say so and ask. Do not
   silently resolve it.
7. If a phase's acceptance criterion cannot be met, say which one and why. Do not report a phase
   complete when it is not.
