# AI Test Executor

**Plain-language test specs → live browser runs. No locators, no test code, no glue.**

You write what a user does, in English. The platform figures out *what element that means* on the
page as it runs, drives a real browser to do it, repairs itself when the UI shifts underneath, and
hands you back a video, a trace, and a Playwright spec file you can commit.

```gherkin
Feature: Checkout

  Scenario: A returning customer completes a purchase
    Given I open the storefront
    When I search for "noise cancelling headphones"
    And I click the first result
    And I click "Add to cart"
    And I click "Checkout"
    Then I should see "Order confirmed"
```

No page objects. No `data-testid` hunting. No selector maintenance when the design system rev bumps.

---

## What's in this repository

This repo contains the **specification**, not the implementation.

| File | What it is |
|---|---|
| [PROMPT.md](PROMPT.md) | A complete, parameterised build prompt. Paste it into a coding agent and it constructs the platform phase by phase. |
| `README.md` | This file — what the system is, how it works, and how to build it. |

The prompt is deliberately generic: runtime, browser driver, LLM provider, storage and frontend
stack are all placeholders you fill in at the top. The architecture holds regardless of what you
plug in.

---

## Why this exists

Traditional UI automation fails in a predictable way. Someone writes a locator. A designer renames a
button. The locator breaks. An engineer spends an afternoon on a test that was never testing the
selector in the first place.

The insight here is that **the locator is not part of the test**. "Click Checkout" is the test.
`page.locator('.btn-primary.checkout__cta')` is an implementation detail that leaked into the
specification — and it leaked because, historically, nothing at runtime could look at a page and
work out what "Checkout" meant.

Something can now. So this platform pushes locator resolution to **execution time**, where the live
page is available to look at:

| Traditional | AI Test Executor |
|---|---|
| Locators authored ahead of time | Locators resolved against the live page |
| Breaks when the DOM changes | Re-resolves and heals |
| Engineers write the automation | Anyone who can describe a flow writes it |
| Maintenance grows with the suite | Maintenance stays close to flat |

---

## How it works

```
  Spec (Gherkin)
       │
       ▼
  ┌─────────┐   feature → scenarios → steps
  │  Parse  │
  └────┬────┘
       ▼
  ┌─────────┐   "I click Checkout" → { type: 'click', target: 'Checkout' }
  │   Map   │   pattern match → synonym lexicon → LLM (last resort)
  └────┬────┘
       ▼
  ┌─────────┐   live accessibility snapshot → score candidates
  │ Resolve │   testId → role+name → label → placeholder → text → … → xpath
  └────┬────┘   deterministic first; LLM fallback only if that fails
       ▼
  ┌─────────┐   drive a real browser through the MCP tool layer
  │ Execute │
  └────┬────┘
       │ step failed?
       ▼
  ┌─────────┐   re-snapshot → ask what changed → retry (bounded)
  │  Heal   │   every attempt recorded as an auditable HealingEvent
  └────┬────┘
       ▼
  ┌─────────┐   video · trace · screenshots · console · network
  │ Collect │   + a generated .spec.ts you can commit
  └─────────┘
```

### The parts that matter

**Deterministic before probabilistic.** The LLM is a fallback, not the engine. Most steps resolve
from the accessibility snapshot with no model call — which is what makes runs fast, cheap and
repeatable. The model is there for the long tail.

**Locator strategies are ranked by durability.** `testId` and `role`+accessible-name survive
refactors; `css` and `xpath` do not. The resolver always emits the most durable strategy that
uniquely identifies the element, and flags the fragile ones as low confidence even when they work.

**Healing is bounded and auditable.** A run that needed healing reports as `passed-with-healing`,
never plain `passed`. Every attempt records what broke, what the model proposed, and whether the
retry worked. Silent self-repair is how a suite quietly stops testing anything.

**LLM output is untrusted input.** Every proposed locator is schema-validated and then verified
against the live page before it is allowed to execute.

**Codegen closes the loop.** A green no-code run emits a conventional Playwright spec using the
locators that actually worked. Exploratory runs graduate into committed tests.

---

## Architecture

Clean architecture, four layers, dependencies pointing inward:

```
api  →  application  →  domain  ←  infrastructure
```

- **`domain/`** — models and repository interfaces. Zero external dependencies, zero I/O.
- **`application/`** — use cases. All orchestration lives here, pure where the work allows.
- **`infrastructure/`** — MCP driver clients, LLM providers, persistence, logging. No business rules.
- **`api/`** — routes, thin controllers, DTOs, validators. A controller validates, calls one use
  case, shapes a response.

Every external system sits behind an interface resolved by a factory. Adding a second LLM provider
or a second MCP server requires **zero** changes above `infrastructure/`. Every browser tool gets its
own file with a shared base for retries, timeouts and error translation.

---

## API surface

Everything is an endpoint before it is a screen. The web console is just a client.

| Group | Endpoints |
|---|---|
| **Feature** | `parse`, `validate-syntax` |
| **Mapping** | `map-step`, `map-scenario`, `check-step` |
| **Driver** | `navigate`, `click`, `type`, `hover`, `drag`, `select-option`, `press-key`, `file-upload`, `handle-dialog`, `snapshot`, `take-screenshot`, `console-messages`, `network-requests`, tab control, `wait-for`, `batch-execute` |
| **LLM** | `suggest-locator`, `generate-step-code`, `generate-full-spec`, `heal-step` |
| **Execution** | `run`, `status/:runId`, `result/:runId`, `artifacts/:runId/*`, `retry-step`, `cancel/:runId`, `history` |

Because each stage is independently addressable, you can use the platform at whatever depth suits
you — validate syntax in CI, map steps to preview coverage, drive a single browser action from a
script, or run the whole pipeline.

---

## The web console

A six-screen React app over the same public API:

- **Dashboard** — run stats, recent executions, quick run.
- **Editor** — Monaco with Gherkin highlighting, live syntax validation, and a step preview showing
  the actions each line maps to *before* you run it.
- **Execution** — live per-step progress, action log, healing events inline, cancel.
- **Results** — pass/fail/heal summary, video, screenshot gallery, trace download, generated spec.
- **History** — filterable, paginated, re-runnable.
- **Settings** — browser config, LLM provider and model, API connection, theme.

---

## Building it

1. Open [PROMPT.md](PROMPT.md) and fill in the placeholder table at the top — runtime, browser
   driver, LLM providers, storage, frontend stack.
2. Paste the whole document into a coding agent as your first message.
3. The agent confirms the architecture, builds **Phase 0** only, and stops.
4. Tell it which module is next. It builds one module per turn.

Thirteen phases, each with an acceptance criterion:

| Phase | Deliverable |
|---|---|
| 0 | Scaffold, config, logging, server, error handling |
| 1 | Domain models and repository interfaces |
| 2 | Infrastructure skeleton and factories |
| 3 | Feature parsing |
| 4 | Step mapping — patterns, synonyms, LLM fallback |
| 5 | Browser driver tools |
| 6 | Deterministic locator resolution |
| 7 | LLM integration and locator fallback |
| 8 | Execution orchestration and artifacts |
| 9 | End-to-end flow, healing loop, codegen |
| 10 | Hardening — validation, rate limits, retries, concurrency |
| 11 | Persistence |
| 12 | Tests |
| B | Web console |

The phase gates are the point. Each one is verifiable by hand before the next begins, so the agent
cannot report progress it has not made.

---

## Configuration

Config resolves `default` → `{NODE_ENV}` → environment variables, validated against a schema at boot
so a missing key fails loudly on startup rather than quietly mid-run.

```bash
LLM_PROVIDER=anthropic
LLM_MODEL=claude-sonnet-5
LLM_TEMPERATURE=0.1        # extraction, not prose

BROWSER_TYPE=chromium
HEADLESS=true

MAX_CONCURRENT_RUNS=3
MAX_HEALING_ATTEMPTS=2
ENABLE_HEALING=true
RECORD_VIDEO=false
TRACE_ENABLED=false
SCREENSHOT_ON_FAILURE=true
```

Full contract in [PROMPT.md](PROMPT.md) §10.

---

## Honest limits

Worth knowing before you adopt it:

- **Cost and latency scale with LLM fallback rate.** A well-instrumented app (real `aria-label`s,
  `data-testid`s, semantic roles) resolves mostly deterministically and runs fast. A `div`-soup app
  will fall back constantly and cost accordingly. The fallback rate is the metric to watch.
- **Healing can mask real regressions.** If a button genuinely disappeared, healing may find a
  plausible substitute. That is why healed runs are reported separately and every event is logged —
  review them, don't rubber-stamp them.
- **Non-determinism is real.** Same spec, same app, occasionally a different locator. Cache accepted
  locators and treat a change in resolution as a signal about the app, not noise.
- **Snapshots consume tokens.** Large pages need pruning before they reach a model. Budget for it.
- **This complements a traditional suite; it does not replace one.** Use it for breadth, exploratory
  coverage, and flows too volatile to maintain by hand. Keep hand-written tests for critical paths
  where you want zero ambiguity — and use the codegen output to move flows into that category once
  they stabilise.

---

## License

MIT
