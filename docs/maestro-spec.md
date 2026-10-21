# Maestro — Cross-Provider Orchestration Spec

**Status:** Draft v0.1 · **Date:** 2026-08-28 · **Owner:** Andrew Miller

Maestro is a persistent, cross-provider, cross-terminal orchestration layer over a
fleet of AI coding agents. It is the maturation of `/orchestrate` from a one-shot,
single-session conductor into a standing command deck: tasks, todos, and git
worktrees that survive session boundaries and can be handed to **any** agent —
Claude Code, Codex, Cursor, or Grok Build.

---

## 1. The core problem

No two agents share a brain. Claude Code's `TodoWrite`, Codex's task list, Cursor's
composer, Grok Build's context — all private, per-session, per-provider. The moment
you open a second terminal or a second provider, coordination collapses to a human
holding it in their head.

**The only substrate every one of these tools speaks natively is the filesystem and
git.** No shared API, no shared memory, no shared MCP. So the coordination layer must
*be* files + git — anything else excludes half the fleet. That constraint is the whole
design.

---

## 2. Architecture — hybrid derived-index board

Two tiers. **Per-repo detail is authoritative; the global board is a derived
projection.** Never hand-edit the global view — `/maestro sync` rebuilds it from the
per-repo task files. One writer per fact; the two-writers problem never arises.

`<projects>` below is `paths.projects` from `~/.config/operator-skills/config.yaml` (default `~/Projects`); the human's handle (`you` in the examples) is `owner.handle` (default `$USER`). See `docs/config.md`.

```
<projects>/.maestro/               # GLOBAL — control plane (DERIVED, do not hand-edit)
  board.md                         # aggregated human dashboard, all repos
  index.jsonl                      # one line per task: id·repo·status·owner·updated
  registry.yaml                    # which repos participate + their absolute paths

<repo>/.maestro/                   # PER-REPO — AUTHORITATIVE detail
  tasks/T-014-auth.md              # full task: frontmatter + goal + context + acceptance
  todos/T-014.todos.md             # granular checklist for that task
  locks/T-014.claim.json           # current owner + heartbeat (concurrency control)
```

**Why markdown+frontmatter over SQLite:** it is git-diffable (you *see* who changed
what in history), human-editable mid-flight in any editor, and every LLM parses it
zero-shot with no client library. The board's readability *is* the feature.

### Worktrees live outside the repo tree

Task worktrees are created as siblings, never inside the repo, to avoid nesting a git
worktree inside its own working copy:

```
<projects>/.maestro/worktrees/<repo>/T-014/    # git worktree, branch maestro/T-014-auth
```

---

## 3. The three boundaries

| Boundary | Enforced by | Prevents |
|----------|-------------|----------|
| **Isolation** | git worktree per task (`maestro/T-*` branch) | Parallel agents clobbering each other's files |
| **Concurrency** | claim file with agent id + heartbeat | Two sessions grabbing the same task |
| **Visibility** | derived `board.md` | Losing the cross-fleet picture across terminals |

---

## 4. Data schemas

### 4.1 Task file — `<repo>/.maestro/tasks/T-<id>-<slug>.md`

Authoritative. Human- and machine-editable. Frontmatter is the contract; the body is
the brief that gets projected into each worktree's `PROMPT.md` on route.

```yaml
---
id: T-014                          # unique within the repo; globally namespaced as <repo>/T-014
title: Refactor auth to Neon Auth
status: open                       # open | claimed | in-progress | review | blocked | done
owner: null                        # provider@session once claimed, e.g. codex@term-2
provider_hint: codex               # suggested best-fit provider (advisory, not binding)
worktree: null                     # abs path once spun, else null
branch: null                       # maestro/T-014-auth once spun
issue: null                        # optional external link, e.g. gh#231 (Codex handoff)
depends_on: []                     # [T-011, other-repo/T-3] — local or global ids; load-bearing (§14.2)
priority: 2                        # 1 (now) .. 4 (someday)
# Optional (§14.1) — scalars or inline lists only, no commas inside values:
# client: truleo                   project: sdr-forecast         deadline: 2026-10-23
# scope: [src/auth/**]             uses: [composio:truleo]       wu: AD-005
# blocked_by: [@andrew]            blocked_reason: waiting on creds
# budget_minutes: 90               budget_usd: 5
created: 2026-08-28T09:00
updated: 2026-08-28T09:00
---

## Goal
One paragraph: the true intent, not the surface ask.

## Context pointers        ← the "read this first" that saves every cold session
- repo: acme app (read its CLAUDE.md first)
- touch: src/auth/**, proxy.ts
- prior art: dev-notes/decisions/2026-08-01-neon-auth.md

## Acceptance
- [ ] Bulleted, checkable definition of done
- [ ] Build + type-check pass
```

### 4.2 Todos file — `<repo>/.maestro/todos/T-<id>.todos.md`

The granular, in-flight checklist owned by whichever agent holds the claim. This is
the layer that maps to each provider's native todo mechanism — the agent works its
own list, then writes progress back here so the board reflects it across sessions.

```markdown
# T-014 todos — owner: codex@term-2 — updated: 2026-08-28T14:02
- [x] Map current Supabase auth call sites
- [ ] Swap session helper to Neon Auth        ← in progress
- [ ] Update proxy.ts guard
- [ ] Migrate tests
```

Convention: one `- [ ]` / `- [x]` per line. A trailing `← in progress` marker on at
most one line signals the active item. `/maestro sync` counts these for board
progress (`3/12`).

### 4.3 Claim / lock file — `<repo>/.maestro/locks/T-<id>.claim.json`

Presence = the task is owned. Concurrency control for a single human's machine (not a
distributed lock — no Paxos here, just a courteous heartbeat).

```json
{
  "task": "T-014",
  "owner": "codex@term-2",
  "provider": "codex",
  "pid": 48213,
  "session": "7f3a9c1e",
  "claimed_at": "2026-08-28T13:40:00Z",
  "heartbeat": "2026-08-28T14:02:11Z",
  "ttl_seconds": 1800
}
```

`owner` is a role-level id, `<provider>@<short-host>` (§14.4); `session` is the ephemeral
session that last asserted the claim.

**Stale-claim rule:** if `now - heartbeat > ttl_seconds`, the claim is stale — the
agent likely died. `/maestro sync` flags it; `/maestro claim --steal T-014` reclaims
it. Heartbeat is refreshed by the worker on each todo update (cheap, event-driven —
no daemon).

### 4.4 Global index — `<projects>/.maestro/index.jsonl`

Derived cache. One JSON object per line (append-friendly, greppable, never
hand-edited). Rebuilt wholesale by `/maestro sync`.

```jsonl
{"id":"acme/T-014","repo":"acme app","title":"Refactor auth to Neon Auth","status":"claimed","owner":"codex@term-2","progress":"3/12","priority":2,"updated":"2026-08-28T14:02","client":"acme","ready":false,"waiting_on":[]}
{"id":"web-app/T-021","repo":"web-app","title":"Stripe webhook retries","status":"open","owner":null,"progress":"0/0","priority":1,"updated":"2026-08-28T11:10","client":null,"ready":true,"waiting_on":[]}
```

Every row also carries `needs_human`, `project`, `deadline`, `wu`, `scope`, `uses`,
`depends_on` (normalized to global ids), `blocked_by`, `blocked_reason`, `budget_minutes`
and `budget_usd` (§14.1–§14.2).

### 4.5 Registry — `<projects>/.maestro/registry.yaml`

The opt-in list of repos Maestro scans. Keeps sync bounded to participating projects
instead of walking all 50+.

```yaml
repos:
  - name: acme app
    path: ~/Projects/acme app
  - name: web-app
    path: ~/Projects/web-app
id_prefix_from: name        # global ids namespaced by repo name
```

### 4.6 Policy — `<projects>/.maestro/policy.yaml`

Hand-kept, optional, flat. P1a reads only its `repos:` map (repo name → client). Documented
example: [`maestro-policy.example.yaml`](maestro-policy.example.yaml). See §14.5.

---

## 5. Task lifecycle (state machine)

```
        /orchestrate or /maestro new
                    │
                    ▼
   ┌─────┐ claim  ┌─────────┐ work starts ┌──────────────┐
   │ open├───────▶│ claimed ├────────────▶│ in-progress  │
   └─────┘        └─────────┘             └──────┬───────┘
      ▲                                          │ todos done
      │ steal (stale) / release                  ▼
      │                                     ┌──────────┐  merge & close  ┌──────┐
      └─────────────────────────────────── │  review  ├────────────────▶│ done │
                                            └──────────┘                 └──────┘
                          blocked ◀── any state (with reason) ──▶ back to prior
```

- **open → claimed:** a worker writes the claim file (atomic create; if it exists, the
  task is taken).
- **claimed → in-progress:** worktree spun, `PROMPT.md` seeded, agent launched.
- **in-progress → review:** all acceptance boxes checked; branch pushed / diff ready.
- **review → done:** merged to main, worktree torn down, branch deleted. This is the
  `maestro done` verb and it is a **reviewer or human action** — workers stop at `review`
  (§14.3).
- **→ blocked:** any state, with `blocked_by` + `blocked_reason` (`maestro block`); surfaces
  on the board.
- **→ open (release):** `maestro release` drops the claim and keeps the worktree; the reaper
  does the same for abandoned clean work (§14.6).

---

## 6. Neutral seed protocol (the provider-agnostic core)

The research payoff: **all four providers converge on the same three primitives** — a
headless `-p` prompt flag, a folder/worktree targeting flag, and native `AGENTS.md`
ingestion. So the seed is identical for every provider; only the launch string differs.

On `/maestro route T-<id> <provider>`, write into the worktree root:

1. **`PROMPT.md`** — projected from the task file's Goal + Context pointers + Acceptance +
   a pointer to the todos file. This is the vendor-neutral brief.
2. **`AGENTS.md`** stub — `"Read PROMPT.md for the current task. Follow this repo's
   CLAUDE.md for conventions."` Every provider reads `AGENTS.md` from the worktree root
   natively, so this guarantees pickup even if a future build stops accepting a long
   brief as a CLI arg.

**Pass the brief via stdin, not as a quoted arg** — long briefs blow past
argument-length limits. `cat PROMPT.md | <bin> -p ...`.

---

## 7. Provider adapter table

The adapter is a lookup table, not per-provider code. Only the binary name and flag
spelling vary.

| Provider | bin | folder/worktree flag | headless prompt | force / notes |
|----------|-----|----------------------|-----------------|---------------|
| **Claude Code** | `claude` | `cd <worktree>` | `/maestro work T-014` (native skill) | — |
| **Codex** | `codex` | `cd <worktree>` | via `/handoff` → GitHub issue #, then `codex` cites it | already owned adapter |
| **Cursor** | `agent`¹ | `--workspace <path>` | `cat PROMPT.md \| agent -p …` | `--force`, `--output-format json` |
| **Grok Build** | `grok` | `--cwd <path>` / `-w` (worktree) | `cat PROMPT.md \| grok -p …` | `--no-auto-update` (CI-safe) |

¹ Cursor's **headless** binary is `agent` (aka `cursor-agent`) — **not** the `cursor`
editor shim. Common trap.

### Adapter record shape

```yaml
codex:   { bin: codex, folder_flag: null, prompt_mode: issue,  seed: [PROMPT.md, AGENTS.md] }
cursor:  { bin: agent, folder_flag: "--workspace", prompt_flag: "-p", force_flag: "--force" }
grok:    { bin: grok,  folder_flag: "--cwd",       prompt_flag: "-p", force_flag: "--no-auto-update" }
claude:  { bin: claude, folder_flag: null, prompt_mode: native_skill }
```

### Example launch strings

```bash
# Cursor
cd <projects>/.maestro/worktrees/acme/T-014 && cat PROMPT.md | agent -p "Execute the attached task brief" --force --output-format json

# Grok Build
cd <projects>/.maestro/worktrees/acme/T-014 && cat PROMPT.md | grok -p "Execute the attached task brief" --cwd . --no-auto-update

# Claude Code
cd <projects>/.maestro/worktrees/acme/T-014 && claude   # then: /maestro work T-014

# Codex
/handoff T-014   # → GitHub issue #; then `codex` in the worktree referencing the issue
```

**v1 dispatch is human-in-the-loop:** `/maestro route` prepares the worktree + seed and
*prints* the launch string. The human opens the terminal/provider and runs it. No
unattended cross-provider process spawning in v1 — get the substrate proven first.

---

## 8. Skill contracts

Two skills. `/orchestrate` evolves into the **planning front door**; `/maestro` is the
**standing command deck** (subcommands parsed from args).

### 8.1 `/orchestrate "<goal>"` — evolved

**Change in one line:** it stops being a verb that *runs* and becomes a verb that
*seeds*. Its old inline fan-out still works for quick jobs, but the decomposition now
lands on the durable Maestro board any provider/terminal can pick up.

| | Today | Evolved |
|---|-------|---------|
| Decompose goal | ✅ | ✅ (unchanged) |
| Decide shape (fan-out / pipeline / Workflow) | ✅ | ✅ (unchanged) |
| Route to specialist | ✅ inline agents | ✅ **+ can persist each task to the board** |
| Persistence | ❌ dies with session | ✅ writes `T-*` task files |
| Cross-provider | ❌ Claude only | ✅ tasks carry `provider_hint` |

New final step appended to the existing skill: **"If the goal is a standing effort
(spans sessions, or you want to hand pieces to other providers), persist the
decomposition to the Maestro board via `/maestro new` for each task instead of (or in
addition to) spawning inline. Print the resulting board."** Quick one-shot jobs behave
exactly as before — no regression.

### 8.2 `/maestro [subcommand]` — the command deck

| Invocation | Does |
|------------|------|
| `/maestro` | Render `board.md` — the cross-fleet dashboard (runs a sync first) |
| `/maestro new "<title>" [--repo R] [--provider P] [--after T-x]` | Create a task file in the repo's `.maestro/tasks/`, status `open` |
| `/maestro claim T-<id> [--steal]` | Write the claim file (atomic). `--steal` overrides a stale claim |
| `/maestro work [T-<id>]` | **Worker.** Claim → spin worktree + branch → seed `PROMPT.md`/`AGENTS.md` → load context pointers + todos into this session → set `in-progress` → start. No id = pick highest-priority open task in this repo |
| `/maestro route T-<id> <provider>` | Prepare worktree + seed, then print the provider launch string (§7). For `codex`, wraps `/handoff` |
| `/maestro sync` | Reconcile: walk registry repos, read `.maestro/tasks/*` + todos + claims + git worktree state, rebuild `index.jsonl` + `board.md`, flag stale claims and merge-ready tasks |
| `/maestro done T-<id>` | Verify acceptance checked → merge branch → tear down worktree → status `done` |
| `/maestro block T-<id> "<reason>"` | Set `blocked` + reason; surfaces on board |
| `/maestro release T-<id>` | Drop the claim, return to `open` (keeps worktree) |

**Worker (`/maestro work`) is the load-bearing skill** — it runs in each terminal/
provider and is what turns a board row into active work. It must:
1. Claim atomically (fail loud if already owned by a live session).
2. Create the worktree + `maestro/T-*` branch as a sibling (never nested).
3. Project `PROMPT.md` from the task file; write the `AGENTS.md` stub.
4. Read the task's **context pointers** and the repo `CLAUDE.md` before doing anything.
5. Work the todos file, refreshing the claim heartbeat on each update.
6. On completion, push branch / prep diff and flip to `review`.

### 8.3 Six-surface registration

Per `operator-skills/CONTRIBUTING.md`, each new/edited skill registers across six
surfaces, and `docs/claude-ai-skill-reference.md` mirrors skill bodies verbatim. Both
`/orchestrate` (edit) and `/maestro` (new) must run the contributor checklist + verify
script before landing.

---

## 9. Concurrency & failure model

- **Atomic claim:** create `locks/T-*.claim.json` with `O_EXCL` semantics (fail if
  exists). Losing the race = the task is taken; pick another.
- **Heartbeat, not daemon:** the worker rewrites `heartbeat` on each todo update. No
  background process. If the session dies, the heartbeat goes stale.
- **Stale reclaim:** `now - heartbeat > ttl_seconds` → `/maestro sync` marks the claim
  stale on the board; `--steal` reclaims. Past 2×TTL the reaper takes over (§14.6).
- **Merge conflicts:** each task on its own branch/worktree, so conflicts surface only
  at `/maestro done` merge time — normal git, reviewed by a human or `reviewer` agent.
- **No cross-machine sync in v1.** Single human, single machine, multiple terminals/
  providers. Distributed coordination is explicitly out of scope.

---

## 10. Build plan (phased)

**Phase 0 — substrate, single-player.** File formats + `/maestro` (board/new/claim) +
`/maestro sync` + worktree wiring via `EnterWorktree`. Prove it solo: create tasks,
claim, spin worktrees, watch the board update. *If this isn't satisfying solo, adding
providers won't save it.*

**Phase 1 — the two solid adapters.** `/maestro work` (Claude worker) + Codex route
(wrap `/handoff`). Real 2-provider parallelism. Evolve `/orchestrate` to seed the board.

**Phase 2 — Cursor + Grok adapters.** Add the two CLI adapters. Gate on the flag
verification in §11.

**Phase 3 (later, not v1) — automation.** Same-provider auto-claim, a git-hook or
`/loop`-driven `sync`, richer board rendering. Only after the substrate is trusted.

---

## 11. Open unknowns — verify at build time (`--help`, not docs)

These are implementation trivia, not design blockers, but confirm before hardcoding:

1. **Cursor `agent` folder flag** — docs show `--workspace <path>` in one place, not
   corroborated in the CLI overview. Verify with `agent --help`.
   **RESOLVED 2026-08-29**, via `cursor-agent --help` (not `agent --help` — see item 2):
   `--workspace <path>` confirmed exactly as documented ("Workspace directory to use,
   defaults to current working directory"). `route`'s printed launch string doesn't
   actually need it, though — `cd`ing into the worktree first already sets the default,
   same as the `claude`/`codex` rows.
2. **Cursor editor vs agent shim** — bare `cursor <folder>` had a mid-2026 regression
   routing to agent-chat; `cursor -n` / `cursor editor` forced GUI. Irrelevant to the
   headless path but note it so we don't grab the wrong binary.
   **RESOLVED 2026-08-29 — and it's worse than the doc-trap this item anticipated.**
   §7's footnote already said the headless binary is "`agent` (aka `cursor-agent`)."
   On a machine with Grok Build also installed, bare `agent` on `PATH` doesn't
   ambiguously mean "the GUI shim" — it can resolve to **Grok Build's own CLI**,
   confirmed live: `agent --help` here prints `Grok Build TUI` and Grok's usage banner,
   because Grok Build ships its own `agent` binary at `~/.grok/bin/agent`. The real
   Cursor headless binary, confirmed present and correct via its own `--help`, is
   `cursor-agent` — that's now the adapter table's `bin` for `cursor`, not `agent`.
   Never use bare `agent` as the Cursor bin name; the collision is real, not
   hypothetical.
3. **Cursor arg-length** — confirm a realistically long `PROMPT.md` survives; prefer
   stdin piping (already the plan). **Still open** — not verified against a real
   headless run (out of scope for a `--help`-only pass); the launch string still pipes
   `PROMPT.md` via stdin rather than passing it as an arg, so the risk this item
   flagged is mitigated by design either way.
4. **Cursor `.cursor/rules` on headless** — confirm the headless `agent` reads
   `.cursor/rules/*.mdc` the same as the GUI (docs conflate CLI/editor parity).
   **Still open** — not verified; would require a real run.
5. **Grok `--cwd` + `-w` interaction** — does `--cwd` set source repo and `-w` create a
   worktree relative to it, or are they mutually exclusive? Verify with `grok --help`.
   **RESOLVED 2026-08-29**, via `grok --help`: `-w`/`--worktree` is documented as
   inert in single-turn mode — "Headless (`-p`) does not create a worktree from this
   flag." So there's no `--cwd`/`-w` interaction to worry about in the launch string
   at all: `route` uses `--cwd .` alone, pointed at the worktree Maestro already
   seeded, and `-w` is simply never passed.
6. **Grok OSS vs hosted build** — xAI open-sourced Grok Build July 2026; flag
   names/behavior may differ between the hosted-inference and self-hosted builds. Run
   `grok inspect` in a seeded worktree to confirm `AGENTS.md` pickup before trusting a run.
   **Partially resolved.** The build-drift risk this item warned about is real and
   confirmed: the researched `force_flag` (`--no-auto-update`) does **not** appear
   anywhere in `grok --help` on this (self-hosted) build — it was dropped from the
   adapter table and replaced with the confirmed `--always-approve`. The `grok inspect`
   / `AGENTS.md`-pickup half of this item is still **open** — not run, since that
   would mean seeding a real task and isn't a plain `--help` read.
7. **Grok flag spellings** (`--single` vs `-p`, `--json-schema`) — single third-party
   source; verify against `grok --help`.
   **RESOLVED 2026-08-29**, via `grok --help`: both spellings coexist —
   `-p, --single <PROMPT>` ("Single-turn prompt. Prints the response to stdout and
   exits"), `-p` is the short alias. `--json-schema <SCHEMA>` also confirmed present,
   unrelated to prompt delivery. Route's launch string uses `-p` with the brief text
   as its value, matching this exactly.

---

## 12. Naming & lineage

- **System / directory:** Maestro · `.maestro/`
- **Command deck:** `/maestro [subcommand]`
- **Planning front door:** `/orchestrate "<goal>"` (evolved, backward-compatible)

The metaphor matures from *orchestrate* ("conduct one performance") to *Maestro* ("the
conductor who runs the whole ensemble, all night, across every stage"). Same lineage,
bigger reach.

---

## 13. GitHub mirror (hybrid model)

**Local `.maestro/*.md` stays authoritative.** The mirror is a one-way-authoritative,
best-effort projection of each task file onto a GitHub issue — the issue exists so a
human (or a teammate who only lives in GitHub) can see and react to board state without
learning Maestro's file format, not so GitHub can drive the board. Nothing in `sync` or
`board` ever shells out to `gh`; they stay pure-filesystem and offline-safe by design.
Reconciliation lives entirely behind one dedicated verb:

```
maestro mirror [--repo R] [--dry-run]
```

### 13.1 Opt-in, per repo

A repo only mirrors if its `registry.yaml` entry carries `mirror: github`:

```yaml
repos:
  - name: acme app
    path: ~/Projects/acme app/acme-app
    mirror: github        # opt-in — absent (the default) means mirror never touches this repo
```

Absent key = off. `mirror` with no `--repo` walks every opted-in repo in the registry;
`--repo R` scopes to one. A repo with no resolvable GitHub `origin` remote (or a
non-GitHub host — GHE, GitLab, ...) is skipped with a warning, not a hard failure.

### 13.2 Status → GitHub state/labels

One lookup table, `STATUS_GH_MAP` in `maestro.mjs`, drives both state and labels — no
assignee; owner stays in the body footer.

| status | issue state | labels |
|---|---|---|
| `open` | open | `maestro`, `maestro:open` |
| `claimed` | open | `maestro`, `maestro:claimed` |
| `in-progress` | open | `maestro`, `maestro:in-progress` |
| `review` | open | `maestro`, `maestro:review` |
| `blocked` | open | `maestro`, `maestro:blocked` |
| `done` | **closed** | `maestro`, `maestro:done` |

Title is always `T-<id>: <task title>`, regenerated every run.

### 13.3 Issue body — footer + hidden marker, no comment trail

The body is a full re-render each reconcile (never appended to): Goal + Context
pointers + Acceptance (same three sections `buildPrompt` projects into `PROMPT.md`),
then a managed footer —

```
---
**Owner:** codex@term-2
**Status:** in-progress
**Priority:** 2
**Progress:** 3/12
**Local path:** ~/Projects/acme app/acme-app/.maestro/tasks (T-014)

<!-- maestro-task: acme app/T-014 -->
```

The `<!-- maestro-task: <repo>/T-<id> -->` marker is how the mirror finds "its" issue
again without a stored issue number (§13.4) and is regenerated identically every run —
it is never hand-edited. There is deliberately no comment trail; status history lives in
git (the task file's own commits), not as a growing issue thread.

### 13.4 Create-vs-reconcile

- **No `issue:` in frontmatter** — first tries to *recover* a pre-existing
  `label:maestro` issue whose body already contains this task's marker (covers a reset
  or hand-edited frontmatter without the issue itself having been touched); adopts its
  number. Only if nothing matches does it create a new issue via `gh issue create
  --body-file <tmp>` (never `--body` inline — long briefs and shell-escaping both argue
  for a file). Either way, the resulting number is written straight back onto the task
  file as `issue: gh#<n>` via the existing `set`-style frontmatter setter
  (`setTaskFields`) — no separate `maestro set` invocation needed.
- **`issue:` already present** — reconciled against a single batched
  `gh issue list --label maestro --state all --json number,title,state,labels,body`
  call per repo (not one call per task, to stay within rate limits on a repo with a
  large board), and **patched only on drift**: title, body, and labels are diffed
  field-by-field against the fetched issue and only the fields that actually changed are
  sent to `gh issue edit`; state changes (open ⇄ closed) go through `gh issue
  close`/`gh issue reopen` separately. A task whose recorded issue number isn't found in
  that batch (label manually removed, etc.) is skipped with a warning rather than
  silently recreated.

### 13.5 Failure model

One task's `gh` failure (network blip, permissions, a malformed body) is caught and
reported inline — it never aborts the rest of the batch, the same one-writer/no-cascade
posture as `sync`'s per-task warnings. If `gh` itself isn't on `PATH`, the whole `mirror`
run skips with a single warning instead of failing loudly, matching `route`'s
missing-binary posture (§7) rather than `claim`'s hard-fail posture.

### 13.6 `--dry-run`

Prints the exact `gh issue create`/`edit`/`close`/`reopen` invocation(s) it would run —
resolved title, labels, state, and the body-file path — without executing anything or
writing back `issue:` frontmatter. Always the first move on a repo that hasn't mirrored
before.

### 13.7 Known follow-up

`done`/`block`/`release` aren't built yet (§10, §8.2 build plan). Until `done` exists,
flipping `status: done` by hand (or once `done` ships) only closes the mirrored issue on
the *next* `mirror` run, not the moment the status changes — expected, not a bug, given
`mirror` is the only place this CLI talks to the network and nothing else triggers it
automatically.

---

## 14. Agent Ops P1a — making the substrate true

Added 2026-10-21 (design: the Agent Ops system design, §3–§4, §9). Everything here is a
change to `maestro.mjs`; the sibling `events.mjs` (§14.7) is optional and owned elsewhere.

### 14.1 New task frontmatter

All optional, all flat (scalars or inline lists, no commas inside values), all preserved by
`set`: `client`, `project`, `deadline`, `scope`, `uses`, `blocked_by`, `blocked_reason`,
`budget_minutes`, `budget_usd`, `wu`. `set` takes them as flags (`--client`, `--scope a,b`,
`--blocked-by x,y`, …; `none` clears one). `blocked_by` entries are `@person`,
`external:<who>`, `resource:<name>`, a task id (`T-3` or `repo/T-3`), or — produced by `done`
on a merge conflict — `conflict:<default-branch>` (e.g. `conflict:main`).

### 14.2 Readiness

`sync` computes, per task:

```
waiting_on = depends_on entries whose task is not done            (local or global ids; missing = unresolved)
           + blocked_by entries (a task id that is done counts as resolved)
ready      = status == open  AND  waiting_on is empty
```

Both go into `index.jsonl` (`ready`, `waiting_on`) and the board gains a **waiting on**
column (ids in the task's own repo are shown without the repo prefix). A dependency **cycle**
(including a self-dependency) makes every task in it `ready: false` with
`waiting_on: ["cycle"]` and prints a warning on stderr.

`claim`, `work` and `route` refuse a task whose `waiting_on` is non-empty. `--force` overrides
and is logged (a `say` on the task channel and a `claim` event with `action: force`). The gate
checks `waiting_on`, not `ready`, so a task you already hold can be re-entered, and
`claim --resume` on your own claim skips it.

`set --status <x>` on a `blocked` task clears `blocked_by`/`blocked_reason` unless the same
call sets them. `release` keeps them (an open task that is still waiting stays not-ready).

### 14.3 `done`, `block`, `release`

- **`release T-id`** — drop the claim, status `open`, owner null; the worktree and branch stay.
  Refused on a `done` task.
- **`block T-id --by <blocker>[,…] "reason"`** — status `blocked`, `blocked_by` (replaced),
  `blocked_reason`; the claim is kept. Each `@handle` blocker also files an `ask` on the task
  channel, so it lands in `inbox`/the board's NEEDS YOU block.
- **`done T-id [--no-merge]`** — a **reviewer or human action**; workers end at `review`.
  Refuses (state untouched) unless: status is `review`; every Acceptance box is checked (the
  live todos file when it has boxes, else the task's Acceptance section; zero boxes is a
  refusal); the task channel has no open ask. Then, unless `--no-merge`:
  1. the task worktree must have no uncommitted changes, the repo checkout must be on the
     default branch (`origin/HEAD`, else `main`, else `master`) with no tracked changes outside
     `.maestro/` — otherwise refuse and suggest `--no-merge` + a manual merge;
  2. `git merge` the task branch (fast-forward when possible, merge commit otherwise). On a
     conflict the merge is **aborted**, the task becomes `blocked` with
     `blocked_by: [conflict:<default-branch>]`, a `say` and `error`/`state` events are recorded, and
     the command exits non-zero;
  3. `git worktree remove`, delete the branch, status `done`, claim released.
  `--no-merge` skips step 1–3's git work: status and claim only. **Nothing destructive is driven
  by the frontmatter `worktree:` value.** The worktree that is dirty-checked and removed is
  derived from git: the `git worktree list` entry whose branch is the task's `branch:`, and only
  if it sits at the exact path Maestro creates for the task
  (`<projects>/.maestro/worktrees/<repo>/<task>`) and is not the main checkout. A recorded
  `worktree:` that disagrees is ignored with a warning (for `reap` it makes the claim
  "needs you"). `branch:` must be a plain branch name and, for `done`, this task's own
  `maestro/T-<n>-*` branch; branches are always addressed as `refs/heads/<name>` so a same-named
  tag cannot be merged instead. The branch is only reported deleted if `git branch -d` succeeded.
  Git runs with user-config hooks, fsmonitor, external diff, submodule recursion and system
  config disabled; this is **not** full isolation — filters and merge drivers defined in the
  repository's shared `.git/config` still run, so don't point Maestro at an untrusted repo. `branch:` must be a plain branch name.

`set --status done` remains a raw field edit that skips all of this.

### 14.4 Actor ids and `--resume`

The default owner is the role-level `<provider>@<short-host>` (`claude@macbook-air`,
`codex@macbook-air`) instead of `<user>@claude`/`<user>@cli`. Provider comes from `--provider`,
else `MAESTRO_PROVIDER`, else `claude`; host from `MAESTRO_HOST`, else the short hostname.
The ephemeral **session** (`MAESTRO_SESSION`, else `CLAUDE_CODE_SESSION_ID` — what Claude Code
exports — else `CLAUDE_SESSION_ID`, else a random 8-hex per process) is recorded in the claim file as `session` and on every event. Old owner strings keep
displaying — the owner is never parsed.

`claim --resume` (also `work --resume`) re-claims a task whose existing claim has the **same**
owner string: no steal, status unchanged, `session`/`pid`/`heartbeat` refreshed. A **stale**
claim, or one from the same session, resumes freely. A **live** claim held by a *different*
session of the same role is refused unless `--takeover` is passed (role-level ids are shared by
every session of a role, so that session may still be running); a takeover is logged like a
steal (`claim` event, `action: steal`, `takeover: true`). A claim held by a different owner
follows the normal live/stale rules. Provider for the default id: `--provider`, else
`MAESTRO_PROVIDER`, else `claude` — Codex/Cursor/Grok have no reliable env marker, so they must
export `MAESTRO_PROVIDER` (`route`'s launch strings do).

### 14.5 Client and `policy.yaml`

`sync` writes `client` into every index row: the task's own `client:` field, else
`policy.yaml`'s `repos:` map, else `null`. The file is hand-kept and optional; see
`maestro-policy.example.yaml`. Canonical form is `repos:` + `  repo: client` pairs; `  - repo: client` items and a `  client:` header followed by `    - repo` lines are also read. Unknown sections (`hard_terms:`, `clients:`) are ignored.

### 14.6 `reap [--dry-run]`

The ladder, per claim, using the claim's `heartbeat` and `ttl_seconds` (default 1800):

| Condition | Action |
|---|---|
| heartbeat ≤ TTL | live — nothing |
| TTL < heartbeat age ≤ 2×TTL | STALE (shown by `sync`) — nothing |
| \> 2×TTL, an event file for the claim's session was written in the last 2×TTL (file name ends `-<token>.jsonl`, token = `sessionFileToken(session)` from `events.mjs`, else the first 8 chars of the session, lowercased) | treated as active — nothing |
| \> 2×TTL, worktree **clean** (no uncommitted changes, no commits beyond the default branch that exist on no remote) | **release**: claim dropped, owner null, `claimed`/`in-progress` → `open` (a `review`/`blocked` status is kept), `say fleet "reaped <repo>/T-x from <owner>"`, `claim` event (`action: release`, `reason: reaped`) |
| \> 2×TTL, worktree dirty, has unpushed commits, or cannot be verified | never automatic — listed under **⚑ needs you: abandoned work** |

Seeded `PROMPT.md`/`AGENTS.md` do not count as dirty. Every non-dry run appends one JSON line
(`ts, host, ok, scanned, live, stale, active, errors, released[], needs_you[], duration_ms`) to
`<projects>/.maestro/events/_system/reaper.jsonl`; a dry run writes nothing. The `needs_you` array is a stable snapshot shape other tools read: each element is `{ id, owner, status, since, age_min, worktree, branch, reason }` (`id` = `<repo>/T-n`; `since` = ISO time of the claim's last heartbeat, i.e. when it went quiet — the line's own `ts` is "now"; fields may be `null`). The scheduled job
(`skills/maestro/launchd/`) runs `sync && reap` every 300 s.

### 14.7 Event hook points and the `events.mjs` contract

`maestro.mjs` imports an optional sibling `./events.mjs` at start-up; absent or broken means
every hook is a no-op. Hook points: claim acquire/steal/resume/release/force, heartbeat
(throttled to one per 10 min per claim), `say`/`ask`/`answer` (`message`), `handoff`,
`set --status`/`work`/`block`/`release`/`done` (`state`, `data.from`/`data.to`), conflict
(`error`, `class: conflict`), reap (`claim`, `action: release`).

```js
appendEvent(evt, { projectsDir })   // MUST be synchronous (returns true/false); must never throw into the caller
// evt = { type, task, actor, session, client, data, refs, to }
//   type    claim | heartbeat | message | handoff | state | error
//   task    global id "repo/T-3", or null (fleet messages)
//   actor   role-level id (claude@host); for messages, the message author
//   session MAESTRO_SESSION | CLAUDE_SESSION_ID | random 8-hex
//   client  resolved client or null;  data: type-specific;  refs: [mid…];  to: addressee or null
cmdEmit(argv, ctx)  cmdStatus(argv, ctx)  cmdWho(argv, ctx)   // may return a number = exit code
// ctx = { projectsDir, handle, repo /* registry entry or null */, host, actor, session }
```

Steal/takeover events carry both `data.prev_owner` and `data.from` (same value). `appendEvent` must be synchronous: `fail()` exits immediately, so a promise it returned would be lost; Maestro only bounds-waits (500 ms) for a promise if one happens to be pending, to avoid hanging. Argument parsing: a bare `--` makes everything after it positional, and free text (`say`/`ask`/`answer`/`handoff`/`block`/`new`) starting with `-` is rejected without it.

`maestro emit|status|who` forward their raw arguments and `ctx`; without the module they print
`events module not installed` and exit 1.

### 14.8 Not in P1a

WIP limits, tiers, `next`, auto-`say` on unblock (a `sync` diff), budget gates, `brief`.
