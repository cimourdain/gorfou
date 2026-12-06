# Gorfou – Backlog

This document maintains a prioritized backlog of tasks to perform, as Stories of small, ordered
tasks. Its conventions are in section 0; the questions still to settle before some tasks are
closed are in section 1. Decisions already taken are recorded in [DECISIONS.md](./DECISIONS.md).

This repository is a **template**: section 2 is the backlog that takes it from an empty
repository to a working Tauri + Vue application with its List/Settings/About pages, its local
tooling, its documentation site and its release pipeline. A project generated from this template
keeps using the same conventions for its own, unrelated backlog, once this one is delivered.

This document is split in three parts:

0. **Conventions** — how Stories and tasks are defined and executed.
1. **Questions and decisions to review** — questions to answer (or explicitly defer) before/while
   building the tasks.
2. **Backlog** — the prioritized Stories and tasks, as Stories made of small, ordered tasks (see
   the conventions of section 0).

---

## 0 - Conventions

Tasks whose acceptance criteria have been verified are deleted from this file — it only tracks
remaining work; the features they delivered are described in
[docs/en/guide/features.md](./docs/en/guide/features.md). Each decision that answers a question
here is moved to [DECISIONS.md](./DECISIONS.md).

### 0.1 Definitions conventions

#### 0.1.1 Story definition conventions

A Story groups the small, ordered tasks that deliver one feature or change. It lives in a priority
subsection of the Backlog (§2).

**Required attributes:**

- **Title:** `Story <STORY_ID> - <NAME>`. `<STORY_ID>` is made of the initials of `<NAME>`, in
  uppercase (e.g. `Template Identity` gives `TID`).
- **Introduction:** its purpose, scope, the facts to keep in mind and the design decisions already
  taken. A `Refinement` task upserts it.
- **Tasks:** an ordered list of tasks (see 0.1.2). The order is the definition order, and a task's
  `Pre-requisites` line gives its dependencies. A Story may start with `Refinement` tasks that
  define and analyse its requirements and build its `Action` tasks, keeping them as atomic as
  possible (one small, independently verifiable change per task).

Template of a Story:

```markdown
#### Story <STORY_ID> - <NAME>

<Introduction: purpose, scope, facts to keep in mind, design decisions.>

##### <STORY_ID>-00 - Refinement - <TASK_NAME>

<A `Refinement` task, optional: see 0.1.2.>

##### <STORY_ID>-01 - Action - <TASK_NAME>

<An `Action` task, following the template of 0.1.2.>
```

#### 0.1.2 Task definition conventions

A Story's task is titled `<STORY_ID>-<TASK-ID> - <TASK_TYPE> - <TASK_NAME>`. `<TASK-ID>` is a
two-digit number and `<TASK_TYPE>` is `Refinement` or `Action`.

**Task types:**

- A `Refinement` task defines and analyses the Story's requirements. It upserts the Story's
  introduction with its purpose, and builds the Story's `Action` tasks, keeping them as atomic as
  possible (one small, independently verifiable change per task), each with its `Agent` line and,
  when it applies, its `Persisted data impact` line.
- An `Action` task follows the template below.

**Agent level:** every task (`Refinement` and `Action`) has an `Agent` line: `<tier> / <effort> —
<why>`. Pick the **cheapest** pair that can do the task reliably, to keep its token consumption
minimal; a `Refinement` task sets it on each `Action` task it builds. The tiers are capability
tiers, not a specific vendor's model name, so the convention stays usable whichever coding agent a
project ends up using. Rule of thumb:

```text
| Task                                                                                                      | Agent                           |
| --------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Mechanical change: rename, wording, one-file fix, doc update following a known change                     | `small/fast model, low effort`   |
| Usual feature or bug fix on a few files, with its tests and docs                                          | `capable model, medium effort`   |
| Large but well-specified work: many files, long docs rewritten to match the code                          | `capable model, high effort`     |
| Analysis and task writing (`Refinement`), cross-cutting refactor, a subtle UI/UX rule                      | `most-capable model, medium effort` |
| Only when a cheaper level failed or the design is open: deep investigation, hard debugging                | `most-capable model, high effort` |

A higher effort/tier than these is never set by default.
```

**Usage examples:** a task that exposes a component for others to use (a UI component, a page to
build on, a function, a command, an interface, a configuration entry) documents an example of its
use in `docs/en/`, one that works as written, with a screenshot when the example changes what is on
screen. It is part of the task's acceptance, whether or not the task says so.

**Persisted data impact:** a task whose change touches what the app persists (a new settings file,
a new field of a JSON file already written, the exported/imported format) states it in a
`Persisted data impact` line of its template: the change, and whether it needs a migration for
files written by an earlier task (the template has no installed base yet, so early tasks rarely
need one; Story IEX's export format does, once released). A task without such a change omits the
line.

Template of an `Action` task:

```markdown
##### <STORY_ID>-<TASK-ID> - Action - <TASK_NAME>

- **Type:** Bug fix | Feature | Precision (refines an existing task).
- **Agent:** <tier> / <effort> — <why this level is enough, see the agent level rule>.
- **Pre-requisites:** <The tasks it depends on, or none.>
- **Persisted data impact:** <Optional — the change to what the app persists; omitted when there is none.>
- **Context:** <Current behavior/situation and why it's a problem or what's missing.>
- **Functional description:** <Expected behavior from the user's point of view: what they should see/do/get, including edge cases and the states involved — not how to build it.>
- **Functional requirements:**
  - <Requirement 1 — one observable, verifiable expectation.>
  - <Requirement 2 — …>
- **Technical details:** <Optional — how to build it: files, data, constraints.>
- **Acceptance criteria:** <Optional — how to verify it is done.>
- **Out of scope:** <Optional — anything explicitly excluded, to avoid over-scoping the task.>
```

#### 0.1.3 Question definition conventions

A question records a point the agent can't settle alone. It is written in section 1.1 and waits
there for the user's answer.

**When a question is created**, when the agent requires user input in one of these contexts:

- A confirmation or question to address following a `Refinement` task (a design point the
  refinement leaves open).
- A confirmation or question to address when the agent requires user input to continue a task's
  execution.

**Required attributes:**

- **Title:** `Q<NN> - <QUESTION_NAME>`, `<NN>` being a two-digit number, unique in the file.
- **Context:** why the question arises, with the task (or Story) it blocks or refines.
- **Examples:** concrete cases showing what each option changes for the user or the code.
- **Options:** two or more distinct options, each with its consequences; the **recommended
  option** is explicitly marked `(Recommended)`.
- **Response:** a placeholder the user fills in.

Template of a question:

```markdown
##### Q<NN> - <QUESTION_NAME>

- **Context:** <Why the question arises, and the task or Story it blocks or refines.>
- **Examples:** <Concrete cases illustrating the options.>
- **Options:**
  1. **<Option A> (Recommended)** — <what it means and its consequences.>
  2. **<Option B>** — <what it means and its consequences.>
- **Response:** _To be answered by the user._
```

**Upon the user's response**, the agent:

1. Completes [DECISIONS.md](./DECISIONS.md) with the decision (and its date), and removes the
   question from section 1.1.
2. Impacts the backlog: updates the Stories and tasks the response changes (their introduction,
   requirements, `Agent` and `Persisted data impact` lines, pre-requisites), and unblocks the
   tasks that waited for it.

### 0.2 Execution conventions

#### 0.2.1 Story execution conventions

When the user asks to perform, implement or execute a Story, execute all of its tasks as follows:

- Execute the tasks in their definition order (a `Refinement` task first, then the `Action` tasks
  it built or completed), respecting their `Pre-requisites`.
- Execute the pre-requisite tasks too, even when they belong to other Stories.
- Use subagents to comply with each task's `Agent` tier and effort level.
- When possible, parallelize the execution of tasks: only tasks with no dependency between them
  and no file in common may run at the same time.
- After the execution of the last task of a Story, run the Per-Change Checklist of
  [AGENTS.md](./AGENTS.md) once for the whole Story, then prepare one commit message for it.

#### 0.2.2 Task execution conventions

A task is executed when the user explicitly asks for it, or as a step of a Story execution (0.2.1).

- **Scope:** when asked to perform "the requested task(s) from TODO.md", to "continue the
  TODO.md", or similar open-ended phrasing, perform only the first not-yet-done task found in §2,
  in document order. Perform more than one task only when explicitly asked to do so.
- **Agent:** perform a task with the tier and effort level its `Agent` line gives, never a
  costlier one; if the task turns out harder than its level, stop and say so instead of raising it
  silently.
- **Post-execution actions:** the Per-Change Checklist of [AGENTS.md](./AGENTS.md).
- **Commit message:** when the execution was triggered by an explicit user request for this task,
  prepare a commit message once the post-execution actions are done. A task executed as a step of
  a Story execution doesn't: the Story's last task does it for the whole Story.

---

## 1. Questions and decisions to review

Decisions already taken (including the foundational ones made while writing this backlog — stack,
packaging, template identity, licensing, multi-environment flavors, update signing) are in
[DECISIONS.md](./DECISIONS.md).

### 1.1 Questions to answer before building

No open question.

---

## 2. Backlog

Prioritized Stories and tasks.

Identity, scaffolding, tooling and pipeline are delivered. Tasks are ordered to minimize upfront
complexity: renaming → documentation → portable Windows build → application shell → the List page's features, from its data model to
its presets → Settings → About → Android → signed updates. Each task is intentionally small.

The generic entity the List page manages is named **Element** throughout. The template provides
the List page and knows nothing of the domain: the application folder declares what an Element is
and how it is searched, shown, sorted, filtered and acted on.

Each Story's **Code** paragraph says where its code goes: to the **template** (`template/` and
`.github/workflows/template-*.yml`), which derived repositories receive by an update, or to the
**repository** (the application folder, `app/` here, and the root files), which an update doesn't
replace. A Story's documentation goes in this repository's `docs/en/` and `README.md`. When template
code needs a change in a repository's file (a dependency, a plugin, a permission), it also gets a
note in `template/UPGRADE_NOTES.md`.

### 2.1 - Priority 1 — Renaming, documentation and portable build

#### Story WPB - Windows Portable Build

Releases offer a portable version for Windows next to the NSIS and MSI installers: an archive to
unpack and run, with no installation. It is a template feature, so repositories created from the
template get it. Tauri has no portable bundle of its own: the archive is made from the built
executable. It follows the renaming to Gorfou, which moved and renamed the files it changes.

The portable version relies on the WebView2 runtime of Windows, and it doesn't update itself: where
the installed version offers to install an update (Story ABT), it offers to see the release. It
keeps its data in the user's data folder, as the installed version, which it shares it with.

**Code:** template: `.github/workflows/template-release.yml`, `template/template.mk`
(`build-win`), the archive's script and tests in `template/scripts/`, and recognising the portable
form in `template/backend/plugin/` and `template/frontend/` (WPB-02). Repository: `docs/en/` and
`README.md` (WPB-03).

##### WPB-01 - Action - Build and publish the portable archive

- **Remaining:** the Windows acceptance criteria below (unpack and run a CI build's archive, and
  see it in a release); its documentation is WPB-03's.
- **Type:** Feature.
- **Agent:** capable model / medium effort — one more asset in the Windows release job.
- **Pre-requisites:** none.
- **Context:** Windows users can only install the application.
- **Functional description:** each release also holds a `.zip` that runs once unpacked.
- **Functional requirements:**
  - The release has `<app name>_<version>_x64-portable.zip`, holding the release flavor's
    executable, any file it needs to run, and the license.
  - The installers, their names, the update manifest and the installation script are unchanged.
  - `make build-win` makes the same archive, of the local flavor.
  - Tests cover the archive's name and content.
- **Acceptance criteria:** on a Windows computer, the archive of a CI build unpacks and the
  application starts; a release holds the archive once one is published.

##### WPB-02 - Action - Make the application recognise its portable form

- **Type:** Feature.
- **Agent:** capable model / medium effort — a small, tested rule read by later Stories.
- **Pre-requisites:** WPB-01.
- **Context:** the executable behaves the same installed or unpacked.
- **Functional description:** the application knows it is portable, so that it doesn't offer to
  update itself.
- **Functional requirements:**
  - The archive holds a marker the application recognises; an installed version never does.
  - The frontend and the backend can ask whether the application is portable, for Story ABT.
  - Both forms use the same data folder.
  - Tests cover both forms.

##### WPB-03 - Action - Document the portable version

- **Type:** Precision.
- **Agent:** small/fast model / low effort — pages following the two tasks above.
- **Pre-requisites:** WPB-02.
- **Context:** the Installation page only describes the installers.
- **Functional description:** a user knows when to pick the portable version, how to run and update
  it by hand, and that it shares its data with an installed version.
- **Functional requirements:**
  - The Installation page, the development workflow's release content, the features page and the
    README cover it, including the WebView2 requirement and the lack of code signing.

### 2.2 - Priority 2 — Application shell

#### Story LLM - Log Level Management

One logger for the Rust backend and the frontend, whose level depends on the build flavor and can
be overridden when the application starts. It comes early because every later task logs its steps
(see [AGENTS.md](./AGENTS.md), "Code Best Practices"). Reading, searching and cleaning the logs
from the application belongs to Story LOG.

- Levels, from the least to the most detailed: `error`, `warn`, `info`, `debug`, `verbose`
  (`trace` in Rust's logging crates).
- Default level per flavor: dev `verbose`, local build `debug`, release `info`.
- Override: the `LOG_LEVEL` environment variable, read at startup. Its name doesn't depend on
  the app's name, so a rename leaves it alone.

**Code:** template: the logger in `template/backend/plugin/` and `template/frontend/src/`, which
the code of `app/` and `template/backend/host/` also logs through; a third-party logging plugin, if
used, is a direct dependency registered in `template/backend/host/` (`Cargo.toml`, `src/lib.rs`,
`capabilities/`). Repository: that plugin's JavaScript package in the root `package.json`.

##### LLM-01 - Action - Add the logger and its default level per flavor

- **Type:** Feature.
- **Agent:** capable model / medium effort — one logging setup shared by backend and frontend.
- **Pre-requisites:** none.
- **Context:** the application has no logger, and nothing tells the running app its flavor's
  log level.
- **Functional description:** a dev run logs everything, a local build logs from `debug` up and a
  release from `info` up.
- **Functional requirements:**
  - Backend and frontend entries go through the same logger, with a timestamp, a level, a source
    and a message.
  - The default level is `verbose` in dev, `debug` in a local build and `info` in a release.
  - An entry below the active level is not written.
  - The active level and where it comes from (default or override) are logged at startup.
- **Technical details:** evaluate `tauri-plugin-log` first. Take the flavor from the same source as
  the flavor config overlays, not from the display name typed a second time.

##### LLM-02 - Action - Allow overriding the log level at startup

- **Type:** Feature.
- **Agent:** capable model / medium effort — a small parser with its edge cases and tests.
- **Pre-requisites:** LLM-01.
- **Context:** only the flavor's default level can be used.
- **Functional description:** setting `LOG_LEVEL` before starting the application changes its
  level, whatever the flavor.
- **Functional requirements:**
  - The five level names are accepted, case-insensitively.
  - An unknown or empty value keeps the flavor's default and logs a warning naming the accepted
    values.
  - The override applies to backend and frontend entries.
- **Out of scope:** changing the level from the interface, and an override on Android or iOS, where
  an environment variable can't be set by the user.

##### LLM-03 - Action - Document the log levels

- **Type:** Feature.
- **Agent:** small/fast model / low effort — documentation following LLM-01 and LLM-02.
- **Pre-requisites:** LLM-02.
- **Context:** nobody knows the default levels or how to change them.
- **Functional description:** contributors and users find the defaults and how to set another
  level.
- **Functional requirements:**
  - `docs/en/contributing/local-usage.md` gives the default level of each flavor and shows how to
    run in dev at `info`: `LOG_LEVEL=info make run-dev`.
  - The Installation guide page shows how to start a release build at `debug`, with the command for
    Linux (`LOG_LEVEL=debug ./<app>.AppImage`), macOS and Windows (PowerShell:
    `$env:LOG_LEVEL="debug"` then start the application), each checked against the real package.
  - It says where the entries can be read (a release started without a terminal, on Windows in
    particular, shows no console output).

#### Story NAV - Application Shell and Navigation

**Code:** template: the routes, sidebar, layout and first tokens in `template/frontend/src/`.
Repository: the application's changes to the pages stay in `app/frontend/src/`; Vue Router joins
the root `package.json` (and the `peerDependencies` of `template/frontend/package.json`).

##### NAV-01 - Action - Add the application's routes

- **Type:** Feature.
- **Agent:** capable model / medium effort — routing setup, no page content yet.
- **Pre-requisites:** none.
- **Context:** the scaffolded app has no routing yet.
- **Functional description:** the four top-level destinations exist as navigable, empty-content
  routes: Home (`/`), List (`/list`), Settings (`/settings`, itself redirecting to its General
  sub-page), About (`/about`).
- **Functional requirements:**
  - Vue Router is added with these routes; each renders a placeholder until its own Story fills
    it in.
  - The routes come from the template's page list: a repository adds, hides or replaces one without
    editing `template/`. A hidden page has no route, and the application still opens on a page when
    Home is hidden.

##### NAV-02 - Action - Build the sidebar

- **Type:** Feature.
- **Agent:** capable model / medium effort — a navigation component read by several later
  Stories (LPR, SPM).
- **Pre-requisites:** NAV-01.
- **Context:** there is no persistent navigation chrome yet.
- **Functional description:** a sidebar, always visible, lists Home, List, Settings and About; a
  "Presets" group under List is reserved (empty for now; Story LPR/SPM populate it); the window's
  title bar shows the current flavor's name (Story MEI).
- **Functional requirements:**
  - The active route is highlighted in the sidebar.
  - The entries come from the template's page list, so an added, hidden or replaced page needs no
    change to the sidebar. What depends on a hidden page, such as the List's presets group, is
    hidden with it.
  - The sidebar exposes a typed slot/prop the List presets (Story LPR) and their sidebar ordering/
    visibility (Story SPM) plug into, without NAV needing to know about presets' internals.

##### NAV-03 - Action - Add the application layout and theming shell

- **Type:** Feature.
- **Agent:** capable model / medium effort — the CSS variable scaffold every later page/theme
  Story builds on.
- **Pre-requisites:** NAV-02.
- **Context:** there is no shared layout (sidebar + page content) nor a place to plug theme
  tokens into yet.
- **Functional description:** every page renders inside the same shell (sidebar + content area),
  and every color used anywhere reads from a CSS custom property, not a literal value, so Story
  THM can retheme the whole app by swapping one set of variables.
- **Functional requirements:**
  - A root layout component wraps the router view with the sidebar.
  - A first, minimal token set (background, text, accent, border colors) is defined once (e.g. a
    `:root` block) and used by the shell/sidebar; Story THM extends it, never replaces the
    mechanism.
  - The token values are those of the default theme, Catppuccin Frappé (see
    [DECISIONS.md](./DECISIONS.md) section 5).

#### Story AC - Application Content

What this application adds to the template, all in the application folder (`app/` here):
its menu structure, its home page, its background tasks and its own theme. A repository created
from the template replaces them with its own. The application folder also holds the List page's
data and definition (Story LST) and the About page's information (Story ABT). The template renders
and runs them, and provides no home page content and no background task of its own.

**Code:** the declarations are the repository's, in `app/frontend/src/` (and `app/backend/` for
Rust code); their types and what reads them are the template's, in `template/frontend/src/` (and
`template/backend/plugin/` where Rust reads them).

##### AC-01 - Action - Define the menu structure

- **Type:** Feature.
- **Agent:** capable model / medium effort — a typed declaration read by the sidebar.
- **Pre-requisites:** NAV-03.
- **Context:** the sidebar's entries come from the template's page list.
- **Functional description:** the application decides which entries its menu has, in which order
  and grouping.
- **Functional requirements:**
  - The menu (entries, order and groups) is declared in the application folder; here it is Home,
    List, Settings and About.
  - It names template and application pages by their identifiers; an unknown one fails clearly.
  - Changing it needs no change to `template/`.

##### AC-02 - Action - Define the home page content

- **Type:** Feature.
- **Agent:** capable model / medium effort — moves the starter screen into the shell.
- **Pre-requisites:** NAV-03.
- **Context:** the starter screen stands alone, outside the application's shell.
- **Functional description:** the Home page shows, inside the shell, the application's content: here
  the Vite, Vue and Tauri logos and the greeting form.
- **Functional requirements:**
  - The Home route renders the content declared in the application folder; the template has none, and
    shows an empty page without it.
  - Its colors come from the theme tokens.
  - The Home guide page and its screenshot show it.

##### AC-03 - Action - Declare the background tasks

- **Type:** Feature.
- **Agent:** capable model / medium effort — the contract Story BGT's runner will use.
- **Pre-requisites:** None.
- **Context:** nothing declares a background task, and the template provides none.
- **Functional description:** the application lists its background tasks in one place; here two
  placeholders, a quick one and a long one.
- **Functional requirements:**
  - The definitions (key, label, description, what runs) are Rust code in the application folder's
    backend, so tasks don't depend on the window; the template holds only their type.
  - Duplicate keys fail clearly.
  - Nothing runs them yet: BGT-00 may refine the contract, and Story BGT builds the runner and the
    page.

##### AC-04 - Action - Define the "Gruvbox Light" theme

- **Type:** Feature.
- **Agent:** capable model / medium effort — one palette over NAV-03's tokens.
- **Pre-requisites:** NAV-03.
- **Context:** only the template's default colors exist.
- **Functional description:** the application brings one theme of its own, "Gruvbox Light".
- **Functional requirements:**
  - The theme is declared in the application folder, with a stable identifier, a light color scheme
    and a value for every token, from Gruvbox's published light palette.
  - A test fails when a token has no value.
  - Story THM lists it after the template's themes, and extends it with the tokens it adds.

### 2.3 - Priority 3 — The List page

#### Story LST - List Page Core, Data Model and Search

The template provides a List page that an application uses with its own data. The application
folder chooses the database and declares the data structure, its mock data and the list's
definition: searched fields, view modes and attributes, sort criteria, filters and actions on a
selection. No attribute name appears in `template/`. The template provides the components that work
with the database and encrypt its content, with JSON, SQLite and PostgreSQL implementations; this
application uses the JSON one
([DECISIONS.md](./DECISIONS.md), "Local data format").

**Code:** template: the storage interface, its implementations and commands in
`template/backend/plugin/`; the List page, the definition's types and its state in
`template/frontend/src/`; LST-06's CI server in `.github/workflows/template-ci.yml`. Repository:
the structure, mock data, choice of database and list definition in `app/`; the List guide page in
`docs/en/guide/usage/features/list.md`.

##### LST-00 - Refinement - Define the list contract and the database components

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — the boundary every later List Story builds on.
- **Pre-requisites:** NAV-03.
- **Context:** nothing says what an application must provide to get a List page.
- **Functional description/requirements this Refinement settles, building LST-01..04:**
  - A typed list definition the application provides: the data structure (each attribute's key,
    label and type, plus the Element's id and title), searched fields, view modes and shown
    attributes, sort criteria and default order, filters, and multi-selection actions.
  - The database structure is defined once, in the application folder, and read by both the frontend
    and the backend; the template validates stored data against it.
  - The template provides a storage interface that does not assume a kind of database (JSON files,
    SQLite, PostgreSQL or another), the JSON implementation, and the commands that use the
    interface. The application chooses an implementation, the template's or its own.
  - Everything passes through one template layer where Story CPP adds encryption, for any
    implementation; the design says what a database can no longer do with encrypted content, and how
    an implementation keeps a secret it needs, such as a server's password.
  - The application provides the mock data written into the database when it is empty.
  - Builds LST-01 (structure, storage and mocks), LST-05 (SQLite), LST-06 (PostgreSQL), LST-02
    (the page), LST-03 (search), LST-04 (routing and docs stub), each an `Action` task.

##### LST-01 - Action - Create the database from the application's structure, with mocks

- **Type:** Feature.
- **Agent:** capable model / high effort — an interface, its JSON implementation and typed commands.
- **Pre-requisites:** LST-00.
- **Persisted data impact:** adds the elements file in the app's data directory, following the
  application's structure; no migration needed (first version). Story CPP adds encryption.
- **Context:** the application stores no data.
- **Functional description:** on first start the database holds the application's mock elements,
  and the frontend reads them through one typed call.
- **Functional requirements:**
  - The structure definition, the choice of database and the mock data (a dozen clearly fake
    elements, with varied attributes) are in the application folder; the template holds none.
  - The storage interface and its JSON implementation are in the template; this application uses
    the latter. A test runs the same commands over a second implementation.
  - An empty database is filled with the mocks once; existing data is never overwritten.
  - Data that doesn't match the structure fails clearly, without being destroyed.
  - Rust and frontend tests cover seeding, reading and a mismatch.
  - Each element has a stable identifier, and the template records its modification date and keeps
    a record of deletions, for Story SYN's merge.

##### LST-05 - Action - Add the SQLite implementation of the storage interface

- **Type:** Feature.
- **Agent:** capable model / high effort — a second implementation, with a native dependency.
- **Pre-requisites:** LST-01.
- **Persisted data impact:** for an application choosing it, a SQLite file in the app's data
  directory; this application keeps JSON, so nothing to migrate.
- **Context:** the template only provides the JSON implementation.
- **Functional description:** an application chooses SQLite in its folder, without writing storage
  code.
- **Functional requirements:**
  - It implements LST-00's interface and passes the same tests as the JSON one, seeding, structure
    mismatch and encrypted content included.
  - It is optional: an application not choosing it builds none of its dependencies.
  - Queries are parameterized; an application's attribute names never become raw SQL.
  - Desktop builds on Linux, Windows and macOS succeed with it; Android is checked by Story AND.
  - The architecture page says how to choose it.

##### LST-06 - Action - Add the PostgreSQL implementation of the storage interface

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — a remote server: connection, secrets and failures.
- **Pre-requisites:** LST-05.
- **Persisted data impact:** for an application choosing it, tables on its server and the local
  connection settings; this application keeps JSON, so nothing to migrate.
- **Context:** the template provides no implementation for a database server.
- **Functional description:** an application chooses PostgreSQL in its folder and says where the
  server is; the app reports clearly when it can't reach it.
- **Functional requirements:**
  - It implements LST-00's interface and passes the same tests as the others, run in CI against a
    real, disposable server; without one, they are skipped with a message.
  - It is optional: an application not choosing it builds none of its dependencies.
  - Connections are encrypted (TLS) unless the application explicitly allows otherwise for a local
    server.
  - The server's password is never in the repository, the build or the logs; it is kept as LST-00
    designs.
  - An unreachable server or refused password shows an error without losing anything.
  - Queries are parameterized.

##### LST-02 - Action - Build the List page skeleton

- **Type:** Feature.
- **Agent:** capable model / medium effort — the base page every later List Story extends.
- **Pre-requisites:** LST-01.
- **Context:** the List route is still an empty placeholder (Story NAV).
- **Functional description:** the template's List page, given the application's definition, shows
  every element as a simple row (title plus its attributes), with no styling polish, filters, sort or selection yet — the foundation the other
  List Stories build on.
- **Functional requirements:**
  - On load, the page calls `listElements()` and renders one row per element, labelled from the
    definition; a test uses a second, unrelated definition.
  - A loading state and an empty state (no element returned) are both handled.

##### LST-03 - Action - Add the search input

- **Type:** Feature.
- **Agent:** capable model / medium effort — one engine function plus the input wiring.
- **Pre-requisites:** LST-02.
- **Context:** there is no way to narrow the list yet.
- **Functional description:** typing in the search field narrows the shown elements to those
  whose searched fields match, live as the user types.
- **Functional requirements:**
  - The search field filters on the fields the definition searches (here the `title`),
    case-insensitively, as a **regular
    expression** (as in the inspiration projects): `^foo-.*-(web|bff)$`, `pay|pricing`.
  - An invalid regular expression is flagged under the field and shows no element, rather than
    throwing.

##### LST-04 - Action - Reserve the List page's shareable state and its docs stub

- **Type:** Feature.
- **Agent:** small/fast model / low effort — a URL query-param contract plus a documentation stub.
- **Pre-requisites:** LST-03.
- **Context:** the later List Stories (LVM, LSR, LFT, LMA, LPR) each add their own piece of page
  state; without an agreed shape up front, each would invent its own convention.
- **Functional description:** the List page's full state (search, filters, sort, view mode,
  visible attributes) is expressed as one reactive object and reflected in the URL's query string,
  so later Stories only add their own key to it.
- **Functional requirements:**
  - A single composable (e.g. `useListState()`) holds the state and (de)serializes it to/from the
    route's query string.
  - `docs/en/guide/usage/features/list.md` (its stub) gains a short "Search" section with its
    screenshot; the rest of the page is filled in as LVM/LSR/LFT/LMA/LPR close.

#### Story LVM - List View Modes and Attributes

**Code:** template: the toggle and the View menu in `template/frontend/src/`. Repository: the view
modes and shown attributes in `app/frontend/src/`; `docs/en/guide/usage/features/list.md`.

##### LVM-01 - Action - Add the Grid/List view toggle

- **Type:** Feature.
- **Agent:** capable model / medium effort — two layouts over the same data.
- **Pre-requisites:** LST-04.
- **Context:** elements are shown as plain rows only; there is no grid.
- **Functional description:** a toggle switches the same (filtered/sorted) elements between a
  **Grid** (cards) and a **List** (table-like rows) layout; the choice is part of the page's state
  (LST-04) so it round-trips through presets later.
- **Functional requirements:**
  - Grid shows one card per element (title + visible attributes, see LVM-02).
  - List shows one row per element in a table, one column per visible attribute.

##### LVM-02 - Action - Add the View menu's attribute visibility

- **Type:** Feature.
- **Agent:** capable model / medium effort — a menu over the Element's dynamic attribute set.
- **Pre-requisites:** LVM-01.
- **Context:** every attribute is always shown; there is no way to declutter the view.
- **Functional description:** a View menu lists every attribute the definition lets be shown,
  each with a show/hide checkbox; the title is always shown. Both Grid cards and List
  rows honor the current selection.
- **Functional requirements:**
  - The menu and the view modes offered come from the application's definition; no attribute name
    appears in `template/`.
  - The visible-attributes set is part of the page's state (LST-04).
- **Technical details:** close out `list.md`'s "View" section with its screenshot.

#### Story LSR - List Sort

**Code:** template: the sort engine and menu in `template/frontend/src/`. Repository: the sort
criteria and default order in `app/frontend/src/`; `docs/en/guide/usage/features/list.md`.

##### LSR-01 - Action - Implement the multi-attribute sort engine

- **Type:** Feature.
- **Agent:** capable model / medium effort — a pure, well-testable sorting function.
- **Pre-requisites:** LST-04.
- **Context:** elements are shown in whatever order the backend returned them; there is no
  explicit ordering yet.
- **Functional description:** the shown elements (after search/filters) are ordered by an ordered
  list of `{attribute, direction}` entries: the first entry decides, the next ones break its ties;
  the default order is the definition's
  (here `title` ascending).
- **Functional requirements:**
  - The sort is stable (equal-by-every-chosen-attribute elements keep their original relative
    order).
  - Numeric attributes sort numerically, string attributes case-insensitively, boolean attributes
    false-then-true (or the reverse, per direction).

##### LSR-02 - Action - Build the Sort menu

- **Type:** Feature.
- **Agent:** capable model / medium effort — a menu wired to LSR-01's engine.
- **Pre-requisites:** LSR-01.
- **Context:** there is no UI to change the sort order yet.
- **Functional description:** a Sort menu lists every sort criterion of the definition with a checkbox to use it in the
  order, a direction toggle (ascending/descending, worded per the attribute's type), and ↑/↓
  buttons to move a used attribute earlier or later in the tie-break order.
- **Functional requirements:**
  - The chosen order is part of the page's state (LST-04).
- **Technical details:** close out `list.md`'s "Sort" section with its screenshot.

#### Story LFT - List Filters

**Code:** template: the filter engine and popover in `template/frontend/src/`. Repository: the
declared filters in `app/frontend/src/`; `docs/en/guide/usage/features/list.md`.

##### LFT-00 - Refinement - Design the generic filter model

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — generalizing grepo's tri-state groups and
  animonitor's numeric ranges to an arbitrary attribute set needs a single, careful rule.
- **Pre-requisites:** LST-04.
- **Context:** neither inspiration project's filters are generic (they're hardcoded to Org/Tags or
  to specific anime attributes); this template needs the same UX over the open `Element.attributes`
  bag.
- **Functional description/requirements this Refinement settles, building LFT-01/02:**
  - One filter group per filter the application's definition declares. A `string`/`string[]`/
    `boolean` attribute gets a **categorical** group: every distinct value seen, each a tri-state
    control (unset → include (green) → exclude (red) → unset); within a group, an element passes
    when it matches at least one **included** value and no **excluded** value (OR within a group).
    A `number` attribute gets a **range** group: an optional inclusive Min and Max.
  - Across groups, an element must pass every group that has any filter set (AND across groups);
    a group with nothing set never excludes anything.
  - Builds LFT-01 (the popover UI) and LFT-02 (the engine), each an `Action` task.

##### LFT-01 - Action - Build the Filter popover

- **Type:** Feature.
- **Agent:** capable model / high effort — a non-trivial, dynamically-built popover UI.
- **Pre-requisites:** LFT-00.
- **Context:** there is no filter UI yet.
- **Functional description:** a Filter button opens a popover with one section per declared
  filter group (per LFT-00's rule); the button turns to an active/alert color while any filter is set.
- **Functional requirements:**
  - Categorical groups show every distinct value as a tri-state chip/checkbox; range groups show
    Min/Max number fields.
  - The current filter set is part of the page's state (LST-04).

##### LFT-02 - Action - Implement the filter engine

- **Type:** Feature.
- **Agent:** capable model / medium effort — a pure function applying LFT-00's rule.
- **Pre-requisites:** LFT-01.
- **Context:** the popover (LFT-01) can express a filter selection, but nothing applies it yet.
- **Functional description:** the shown elements are exactly those passing the search (LST-03)
  and every filter group with something set, applied before sort (LSR) and view (LVM).
- **Functional requirements:**
  - Implements LFT-00's AND-across-groups/OR-within-a-group/inclusive-range rule exactly.
- **Technical details:** close out `list.md`'s "Filters" section with its screenshot.

#### Story LMA - List Multi-Selection and Actions

**Code:** template: selection, the action menu and the action's type in `template/frontend/src/`.
Repository: the actions, the placeholder included, in `app/frontend/src/` (and `app/backend/` for
Rust code they call); `docs/en/guide/usage/features/list.md`.

##### LMA-01 - Action - Add selection (checkboxes, Select all)

- **Type:** Feature.
- **Agent:** capable model / medium effort — selection state shared across Grid/List.
- **Pre-requisites:** LVM-01.
- **Context:** elements can't be selected yet; actions need a selection to act on.
- **Functional description:** each element (card or row) has a checkbox; a "Select all" link
  selects every currently shown (filtered) element and reads "Unselect all" once any is selected; a
  List-view header checkbox mirrors it, showing a mixed state when only some are selected.
- **Functional requirements:**
  - Selection is kept only while the page's filters/sort/view don't change its underlying set in a
    way that drops an element from view (an element that becomes hidden by a filter leaves the
    selection, as in the inspiration projects); switching view mode or leaving the List page
    clears the selection.

##### LMA-02 - Action - Add the action menu and Run button

- **Type:** Feature.
- **Agent:** capable model / medium effort — a registry pattern plus one placeholder action.
- **Pre-requisites:** LMA-01.
- **Context:** a selection exists (LMA-01) but nothing can be done with it yet.
- **Functional description:** while at least one element is selected, the toolbar shows the
  selected count, an action menu and a **Run** button; running an action reports, under the
  toolbar, which elements it skipped or failed on (if any), mirroring the inspiration projects'
  per-element skip/failure report.
- **Functional requirements:**
  - The actions are the definition's `ElementAction`s (`{ key, label, run(elements):
    Promise<ActionResult> }`). The template ships none; this application declares one placeholder
    (logging the number of selected elements) so the flow is demonstrable and testable.
  - Without any declared action, the page offers no selection.
- **Technical details:** close out `list.md`'s "Multi-selection and actions" section with its
  screenshot.

#### Story LPR - List Presets

**Code:** template: presets, their pages and sidebar entries in `template/frontend/src/`, and Rust
code persisting them in `template/backend/plugin/`; a third-party plugin used to persist them
(LPR-03) is wired in `template/backend/host/`. Repository: the List guide page; that plugin's
JavaScript package in the root `package.json`.

##### LPR-00 - Refinement - Design what a preset captures and how its page behaves

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — the isolation rule between the List page's own
  state and a preset's is easy to get subtly wrong.
- **Pre-requisites:** LST-04, LVM-02, LSR-02, LFT-02.
- **Context:** neither Story has defined yet what exactly a preset saves nor how visiting one
  must never leak into the List page's own, separately-remembered state.
- **Functional description/requirements this Refinement settles, building LPR-01..05:**
  - A preset captures the whole `useListState()` object (LST-04): search, filters, sort order,
    view mode and visible attributes.
  - The List page (`/list`) keeps **its own** state across visits (as long as the window stays
    open); a preset's own page (`/list/presets/:id`) opens with **the preset's** state instead,
    never touches the List page's own state, and changes made while visiting a preset aren't saved
    unless the user explicitly updates it (LPR-04).
  - Builds LPR-01 (save), LPR-02 (preset page + sidebar entry), LPR-06 (storage component), LPR-03
    (persistence), LPR-04
    (update/delete), LPR-05 (reset), each an `Action` task.

##### LPR-01 - Action - Add "Save preset"

- **Type:** Feature.
- **Agent:** capable model / medium effort — a form plus the save action.
- **Pre-requisites:** LPR-00.
- **Context:** there is no way to persist the current List page state yet.
- **Functional description:** a floppy-disk "Save preset" button, next to the Filter/Sort/View
  icons, names the current state and saves it as a preset.
- **Functional requirements:**
  - Saving under a name that already exists for an existing preset replaces it (same id).

##### LPR-02 - Action - Add the preset's own page and its sidebar entry

- **Type:** Feature.
- **Agent:** capable model / medium effort — a route + NAV-02's reserved sidebar slot.
- **Pre-requisites:** LPR-01.
- **Context:** saved presets (LPR-01) aren't reachable or visible anywhere yet.
- **Functional description:** every saved preset appears under List in the sidebar (per LPR-00's
  isolation rule) and opens its own page, titled after it, showing the elements under that
  preset's own search/filters/sort/view.
- **Functional requirements:**
  - Navigating away from a preset's page and back to "List" shows the List page's own state,
    unaffected by having visited the preset.

##### LPR-06 - Action - Add the template's storage component for named items

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — the layer every saved file goes through, and
  which encryption is later added to.
- **Pre-requisites:** LST-01.
- **Context:** the template's own data (presets, themes, settings) has no common way to be saved.
- **Functional description:** a feature saves and loads a named item, without handling files.
- **Functional requirements:**
  - `AppStorage`, in the template's backend, saves, loads and deletes named JSON items in the app's
    data directory, over LST-00's storage layer; the frontend calls it through typed commands and
    needs no access to the file system.
  - A name can't lead outside the data directory.
  - An interrupted write keeps the former content; a damaged item is reported and never silently
    replaced.
  - It records identifiers, modification dates and deletions for lists of items (Story SYN).
  - It writes plain JSON; CPP-03 adds encryption inside it without changing its callers.
  - Tests cover each of these.

##### LPR-03 - Action - Persist presets to disk

- **Type:** Feature.
- **Agent:** capable model / medium effort — presets saved through the template's storage component.
- **Persisted data impact:** adds a `presets.json` file in the app's data directory; no migration
  needed (first version).
- **Pre-requisites:** LPR-02, LPR-06.
- **Context:** presets only live in memory so far; they disappear on restart.
- **Functional description:** presets created, updated or deleted survive an app restart.
- **Functional requirements:**
  - Presets are saved through `AppStorage` (LPR-06) as `presets.json`, and loaded on startup;
    no file is written directly.
  - Each preset has a stable identifier and a modification date, and a deletion is recorded, for
    Story SYN's merge.

##### LPR-04 - Action - Add Update and Delete on a preset's page

- **Type:** Feature.
- **Agent:** capable model / medium effort — two actions, available only on a preset's own page.
- **Pre-requisites:** LPR-03.
- **Context:** a preset, once saved, can't be changed or removed yet.
- **Functional description:** on a preset's own page (never on the plain List page, per the
  request), the floppy-disk icon becomes **Update preset** (replaces its saved state with the
  current one) and a bin icon is **Delete preset** (after a confirmation dialog).
- **Functional requirements:**
  - Deleting a preset removes its sidebar entry and its own route stops resolving; no undo.

##### LPR-05 - Action - Add Reset on the List page

- **Type:** Feature.
- **Agent:** small/fast model / low effort — one button clearing the page's own state.
- **Pre-requisites:** LPR-02.
- **Context:** there is no quick way back to the defaults yet; the request specifically asks for
  reset to be on the List page, not on preset pages.
- **Functional description:** a broom icon, next to Save preset, on the **List page only**,
  clears the search, every filter, restores the definition's default sort and the default
  view (mode + every attribute shown).
- **Functional requirements:**
  - The button is not offered on a preset's own page (presets are changed only via Update, LPR-04).
- **Technical details:** close out `list.md`'s "Presets" section with its screenshots (saving a
  preset, a preset's own page).

### 2.4 - Priority 4 — Settings and About

#### Story SET - Settings Shell and General Page

**Code:** template: the shell and the sections list in `template/frontend/src/`. Repository: the
application's changes to the sections in `app/frontend/src/`; `docs/en/guide/`.

##### SET-01 - Action - Add the Settings sub-navigation

- **Type:** Feature.
- **Agent:** capable model / medium effort — nested routing, no page content beyond stubs.
- **Pre-requisites:** NAV-03.
- **Context:** `/settings` is a single empty placeholder route so far (Story NAV).
- **Functional description:** opening Settings shows its own sub-navigation (General, Presets,
  Themes, Import/Export, Sync, Notifications, Background Tasks, Logs), defaulting to General.
- **Functional requirements:**
  - Each sub-page is its own nested route (`/settings/general`, `/settings/presets`,
    `/settings/themes`, `/settings/import-export`, `/settings/sync`, `/settings/notifications`,
    `/settings/background-tasks` — itself holding a further nested per-task route,
    `/settings/background-tasks/:key`, Story BGT —, `/settings/logs`), filled in by Stories SET
    (General), SPM, THM, IEX, SYN, CPP (General's configuration path/password section), NOT, BGT, LOG
    respectively.
  - The sections come from the template's sections list: a repository adds, hides or replaces one. Settings
    opens on the first section shown when General is hidden.
  - The documentation's customization examples gain hiding and replacing a settings section, run as
    written with screenshots: the template had no section to name when they were first written.

##### SET-02 - Action - Add the empty General sub-page

- **Type:** Feature.
- **Agent:** small/fast model / low effort — intentionally empty, per the request.
- **Pre-requisites:** SET-01.
- **Context:** the request specifies General as empty for now.
- **Functional description:** `/settings/general` renders inside the Settings shell with no
  content beyond it, reserved for future settings.
- **Functional requirements:**
  - Replace the "Settings" stub's General part with a short note and screenshot.

#### Story SPM - Settings: Presets Management

**Code:** template: `template/frontend/src/`, and `template/backend/plugin/` for what persisting the
new preset fields needs. Repository: `docs/en/guide/usage/features/presets.md`.

##### SPM-01 - Action - Build the Presets management page

- **Type:** Feature.
- **Agent:** capable model / medium effort — a list with reordering and inline-renaming controls.
- **Persisted data impact:** adds `showInSidebar` (boolean) and `sidebarName` (optional string) to
  each entry of `presets.json` (Story LPR-03); both default to "shown"/unset for presets saved
  before this task.
- **Pre-requisites:** LPR-03, SET-01.
- **Context:** `/settings/presets` is still an empty sub-page stub; List presets (Story LPR) exist
  but can't yet be reordered, hidden from the sidebar or given a distinct sidebar name.
- **Functional description:** Settings → Presets lists every saved preset in its current sidebar
  order, each with a "Show in sidebar" toggle, ↑/↓ reorder buttons and an optional sidebar-only
  display name (the preset's own name is unaffected).
- **Functional requirements:**
  - Toggling, reordering or renaming saves immediately; a page with no preset says so and links to
    the List page.
  - The first entry can't move further up, the last can't move further down.

##### SPM-02 - Action - Wire the sidebar to this ordering

- **Type:** Feature.
- **Agent:** capable model / medium effort — connects NAV-02's reserved slot to SPM-01's data.
- **Pre-requisites:** SPM-01.
- **Context:** the sidebar's Presets group (NAV-02) still shows presets in their raw storage
  order, unfiltered by visibility.
- **Functional description:** the sidebar's Presets group shows only the presets with "Show in
  sidebar" on, in the configured order, using each one's sidebar name when set (else its own
  name), live as Settings → Presets changes it.
- **Technical details:** close out the Presets guide page (its stub) with its screenshot.

#### Story THM - Settings: Themes

**Code:** template: the tokens, included themes, gallery, previews and editor in
`template/frontend/src/`, and Rust code persisting themes in `template/backend/plugin/`. Repository: the
application's own themes and styles (AC-04, THM-06) in `app/frontend/src/`, whose components also
move to the tokens (THM-01); `docs/en/guide/usage/features/themes.md` and the architecture page.

##### THM-00 - Refinement - Design the theme token set and the preview mechanism

- **Type:** Feature.
- **Agent:** most-capable model / high effort — every page built so far needs its colors expressed
  as tokens, and the mock-preview mechanism is reused by every later page/story.
- **Pre-requisites:** NAV-03, AC-02, LST-02, LVM-02, LFT-01, SET-01.
- **Context:** NAV-03 defined a minimal token set; by this point several pages exist and must all
  be re-expressed over one consistent token set before a gallery/custom themes can work.
- **Functional description/requirements this Refinement settles, building THM-01..05:**
  - A complete CSS variable set covers every color used anywhere in the shell, sidebar, Home,
    List (search/filter/sort/view controls, cards, rows) and Settings pages: backgrounds, text,
    borders, accent, hover/selected states, scrollbar.
  - The set must express every included theme ([DECISIONS.md](./DECISIONS.md) section 5), dark
    and light, with each theme declaring its color scheme; text stays readable on its background
    in all of them.
  - Each theme is previewed on a small set of **mock pages** (made-up data, not live app state) —
    one mock per top-level page area (Home, List, Settings) — reused both by the gallery (THM-02)
    and, per the Per-Change Checklist, by every new page a later Story adds.
  - Builds THM-01 (migrate existing pages to the token set), THM-02 (included themes + gallery),
    THM-03/04 (custom theme creation, Basic/Advanced), THM-05 (deletion + docs), each an `Action`
    task.

##### THM-01 - Action - Migrate every existing page to the token set

- **Type:** Refactor.
- **Agent:** capable model / high effort — touches every page built so far, mechanically but
  broadly.
- **Pre-requisites:** THM-00.
- **Context:** colors are still partly literal (NAV-03's minimal set) across the shell/List/
  Settings pages.
- **Functional description:** no visible change for a user; every color reads from THM-00's token
  set.
- **Functional requirements:**
  - No component defines a color literal outside the `:root` token block.

##### THM-02 - Action - Ship the included themes and the gallery

- **Type:** Feature.
- **Agent:** capable model / high effort — palettes plus the mock-preview gallery grid.
- **Pre-requisites:** THM-01, LPR-06.
- **Context:** `/settings/themes` is still an empty stub; only one (default) palette exists.
- **Functional description:** Settings → Themes shows a gallery, one tile per included theme, each
  previewed live on the mock pages (THM-00); clicking a tile applies it at once and it's
  remembered for the next start.
- **Functional requirements:**
  - The gallery ships these twelve themes, in this order:
    - Dark and light Catppuccin: Catppuccin Frappé (default), Catppuccin Latte (light),
      Catppuccin Macchiato, Catppuccin Mocha.
    - Nord: Nord Snow Storm (light), Nord Frost (dark), Nord Aurora (dark).
    - Gruvbox Material: Gruvbox Material dark, Gruvbox Material light.
    - Tokyo Night: Tokyo Night, Tokyo Night Storm, Tokyo Night Light.
  - Catppuccin Frappé is active when no choice has been saved, or the saved theme no longer exists.
  - Exactly one theme is active at a time; the choice is saved through `AppStorage` (LPR-06).
- **Technical details:** take the colors from each palette's official published values, and keep
  one definition per theme so adding a token is checked against all of them (e.g. a test that every
  theme defines every token).
- **Persisted data impact:** adds a `theme.json` (or a `selectedTheme` key of a general settings
  file) holding the active theme's id.

##### THM-03 - Action - Add custom theme creation, Basic mode

- **Type:** Feature.
- **Agent:** capable model / medium effort — a color-picker form over THM-00's token set.
- **Pre-requisites:** THM-02.
- **Context:** only the included themes (THM-02) exist; a user can't make their own yet.
- **Functional description:** "Create a theme" starts from the selected theme's values; Basic
  mode offers a color-scheme choice (light/dark, controlling how native form controls render) and
  one color picker per token, with the live preview (THM-00's mock pages) following every change.
- **Functional requirements:**
  - The new theme is named, created and applied; it's added to the gallery after the included
    themes.
  - Each custom theme has a stable identifier and a modification date, and a deletion (THM-05) is
    recorded, for Story SYN's merge.
- **Persisted data impact:** custom themes are saved through `AppStorage` (LPR-06) as
  `custom-themes.json` (token values keyed by name).

##### THM-04 - Action - Add custom theme creation, Advanced mode

- **Type:** Feature.
- **Agent:** capable model / medium effort — a validated free-text token editor, sharing THM-03's
  form.
- **Pre-requisites:** THM-03.
- **Context:** Basic mode (THM-03) can't express anything beyond "one color per token" (no
  gradients/shadows a future token might need); Advanced mode is the escape hatch.
- **Functional description:** a mode switch on the same creation form offers the raw CSS variables
  as a text area, with a collapsible reference of the available variables; an invalid value is
  reported under the text area without discarding the rest of the edit.
- **Functional requirements:**
  - Switching between Basic and Advanced keeps whatever was already set, converting between the
    two representations.

##### THM-05 - Action - Add custom theme deletion and close out the docs

- **Type:** Feature.
- **Agent:** small/fast model / low effort — one action plus documentation.
- **Pre-requisites:** THM-04.
- **Context:** a custom theme, once created, can't be removed yet.
- **Functional description:** each custom theme has a Delete button; deleting the active one
  restores the default theme, Catppuccin Frappé.
- **Functional requirements:**
  - Included themes can't be deleted.
- **Technical details:** fill in `architecture.md`'s "Theme tokens" section (THM-00's full list)
  and close out the Themes guide page (its stub) with its screenshots (gallery, creation
  form, the app in a couple of the included themes).

##### THM-06 - Action - Let an application extend the template's themes with its own styles

- **Type:** Feature.
- **Agent:** capable model / high effort — the token set, the gallery and the editor all take
  application additions.
- **Pre-requisites:** THM-04.
- **Context:** an application can only bring whole themes (AC-04); its own components have no way
  to be styled consistently in the template's themes.
- **Functional description:** an application adds its own styles to the template's themes, so its
  own pages and components look right whichever theme the user picks.
- **Functional requirements:**
  - In its folder, the application declares additional tokens, their values per theme (with a
    fallback from the template's tokens), overrides of template values for a theme, and style
    rules using them. Nothing in `template/` changes, and an update keeps them.
  - Application tokens appear in the custom theme editor (both modes) and in the gallery's
    previews, and are saved with custom themes.
  - A test fails when a token has no value in a theme, or a declaration names an unknown theme or
    token.
  - A theme added by a later template version still works, through the fallbacks.

#### Story IEX - Settings: Import/Export

**Code:** template: the page in `template/frontend/src/`; reading, validating and encrypting the
file in `template/backend/plugin/`; a third-party plugin, such as for the file dialogs, is wired in
`template/backend/host/`. Repository: the data's structure stays in `app/` (Story LST); that
plugin's JavaScript package in the root `package.json`;
`docs/en/guide/usage/features/import-export.md`.

##### IEX-01 - Action - Add Export

- **Type:** Feature.
- **Agent:** capable model / medium effort — a file-save dialog plus a JSON serializer.
- **Pre-requisites:** LPR-03, THM-02, SET-01.
- **Context:** `/settings/import-export` is still an empty stub; presets and themes can't be moved
  between installs or backed up.
- **Functional description:** "Export settings…" asks where to save, then writes a JSON file
  (named `<package-name>-settings-<date>-<time>.json`, so repeated exports don't overwrite each
  other) holding the chosen parts.
- **Functional requirements:**
  - Two independent, both-on-by-default options: "Include presets" and "Include custom themes"
    (included themes are never exported, they ship with the app).
  - The file holds no secret (there is none to hold yet, but this rules it out for any later
    addition too).
- **Persisted data impact:** defines the export file's JSON schema (a versioned top-level
  `formatVersion` field, so a later task can evolve it without breaking older exports).

##### IEX-02 - Action - Add Import

- **Type:** Feature.
- **Agent:** capable model / high effort — validation plus the two-step (preview, then confirm)
  flow that avoids a silent destructive replace.
- **Pre-requisites:** IEX-01.
- **Context:** there is no way to read an exported file back in yet.
- **Functional description:** "Choose a file…" reads and validates an exported file, showing what
  it holds (its preset/theme counts); nothing changes until "Import and replace" is clicked, which
  replaces the current presets and/or themes (only the parts both present in the file and chosen)
  with the file's.
- **Functional requirements:**
  - A file with an invalid part, an unknown `formatVersion`, or that isn't an export of this app is
    refused whole, with the reason shown; nothing is changed.
  - The other Settings/List pages reflect the imported presets/themes immediately after a
    successful import.

##### IEX-03 - Action - Test the round trip and close out the docs

- **Type:** Feature.
- **Agent:** small/fast model / low effort — one test plus documentation.
- **Pre-requisites:** IEX-02.
- **Context:** export and import exist independently; nothing proves they agree with each other.
- **Functional description:** exporting, then importing the same file on a reset profile, yields
  the same presets and themes back.
- **Functional requirements:**
  - An automated test covers this round trip for both options on and both off.
- **Technical details:** close out the Import/Export guide page (its stub) with its
  screenshot.

##### IEX-04 - Action - Include the settings and the application's data in exports

- **Type:** Feature.
- **Agent:** capable model / high effort — the export format now carries any application's data.
- **Pre-requisites:** IEX-03, LST-01.
- **Persisted data impact:** extends the export format (new parts, a new `formatVersion`); files of
  the former version are still imported.
- **Context:** an export holds presets and custom themes only, not the application's configuration
  and data, which Story SYN synchronizes.
- **Functional description:** export and import also offer "Include settings" and "Include data".
- **Functional requirements:**
  - Data is read and written through the storage interface, whatever the database, and validated
    against the application's structure before anything is replaced.
  - Secrets (passwords, Story SYN's credentials) and what belongs to one computer (the data folder's
    path) are never exported.
  - A failed import leaves everything as it was.
  - The file carries each item's identifier, modification date and the deletion records, which
    Story SYN's merge needs.

##### IEX-05 - Action - Add optional password encryption of exports

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — reuses CPP-03's scheme for a portable file.
- **Pre-requisites:** IEX-04, CPP-03.
- **Persisted data impact:** adds an encrypted form of the export file, saying how to derive its
  key; plain exports are unchanged.
- **Context:** an export is always readable by whoever gets the file.
- **Functional description:** "Protect with a password" (off by default) encrypts the export;
  importing such a file asks for the password before showing what it holds.
- **Functional requirements:**
  - The password is chosen for the export, confirmed, and kept nowhere; it need not be the
    application's. The page says it can't be recovered.
  - The file alone is enough to decrypt it on another computer with the password.
  - A wrong password says so and allows another try; a damaged or altered file is refused whole.
  - Exporting without a password while the application's data is encrypted warns that the file
    will be readable.
  - Tests cover the round trip, a wrong password and an altered file.

#### Story CPP - Settings General: Configuration Path and Password Protection

Extends the General sub-page (Story SET) with the two settings it was left empty for: where the
app's local data lives, with a safe way to move it, and an optional password that, once set,
encrypts everything the app persists. See [DECISIONS.md](./DECISIONS.md) section 4.

The encryption applies to the template's JSON files and to the application's database, whatever it
is, through the storage components of Story LST. Relocation moves the local files only: a database
on a server stays where it is.

**Code:** template: `AppStorage`, relocation and encryption in `template/backend/plugin/`; the General
section and the unlock prompt in `template/frontend/src/`. Repository: the test over the example
application's data (CPP-06) goes with it, in `app/`; the pages of CPP-06 and CPP-07
in `docs/en/`.

##### CPP-00 - Refinement - Design the storage module, the relocation flow and the encryption scheme

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — a cross-cutting module every other
  persisted-data Story (LPR, THM, IEX, BGT, LOG) ends up going through; getting its contract and
  the no-recovery trade-off right matters more than any single task.
- **Pre-requisites:** SET-02, LST-01, LST-05, LST-06, LPR-06, LPR-03, THM-02, THM-03.
- **Context:** presets and themes already go through `AppStorage` (LPR-06), and the database
  through Story LST's storage layer, both in clear; nothing lets a user relocate or encrypt their
  data.
- **Functional description/requirements this Refinement settles, building CPP-01..07:**
  - LPR-06's `AppStorage` module becomes the only way any part of the app reads or
    writes persisted content: the JSON "slots" (presets, themes, general settings, background task
    schedules/history — Story BGT —, and the log files — Story LOG) and the application's database,
    over LST-00's storage interface. It transparently encrypts on write and decrypts on read
    whenever a password is set, and is a plain passthrough otherwise, so no caller needs to know
    which mode it's in, nor which database is behind.
  - Relocating the configuration path follows animonitor's Data folder pattern: pick a new
    folder, then "Restart and move my data" restarts the app, which copies everything there,
    verifies the copy, and switches to it; the old folder is kept until an explicit, separate
    confirmation deletes it; a folder that already holds this app's data is never overwritten.
  - The password, once set, derives an encryption key (a password-based KDF; the exact algorithm
    is CPP-03's technical detail, not a product decision) kept in memory only for the running
    session, never written to disk; a small unencrypted marker file records that a password is
    set and holds what's needed to verify an attempt (not the password itself). Losing the
    password makes the encrypted data permanently unrecoverable — there is no backdoor, no
    recovery question, nothing: the warning (CPP-02) says exactly this.
  - Exported files (Story IEX) are not encrypted by the application's password: they are plain,
    portable JSON unless the user protects an export with a password of its own (IEX-05).
  - Builds CPP-01 (path display + relocation), CPP-02 (password definition + warning), CPP-03
    (encryption in `AppStorage` + marker file), CPP-04 (encrypting what already exists), CPP-05
    (the startup unlock prompt), CPP-06 (showing the encryption in the example), CPP-07
    (documenting its impacts), each an `Action` task.
  - Settles what encryption does to file names, folder names and the database's own names (tables,
    keys): which stay readable and why, or how they are hidden.

##### CPP-01 - Action - Show and relocate the configuration path

- **Type:** Feature.
- **Agent:** capable model / high effort — a multi-step, restart-crossing flow with real
  data-loss risk if done carelessly.
- **Pre-requisites:** CPP-00.
- **Context:** the app's data directory (already used by Story LPR's presets and Story THM's
  themes) is wherever Tauri's default path API points it to; nothing shows it or lets it move.
- **Functional description:** Settings → General shows the current configuration folder path;
  "Change folder…" picks an empty or new folder, then "Restart and move my data" restarts the
  app, which copies the whole folder there, checks the copy, and switches to it; the old folder
  stays until "Delete the old folder…" (after a confirmation).
- **Functional requirements:**
  - A folder already holding this app's own data is never overwritten: it's used as-is instead
    (the current data is left untouched), mirroring animonitor's rule.
  - A failed move keeps the data where it was and explains why; a move waits for any running
    background task (Story BGT) to finish first.

##### CPP-02 - Action - Add the optional password setting and its warning

- **Type:** Feature.
- **Agent:** capable model / medium effort — a form plus a prominent, unambiguous warning.
- **Pre-requisites:** CPP-00.
- **Context:** there is no password/encryption concept yet; this task only adds the setting and
  its warning, the encryption itself is CPP-03.
- **Functional description:** Settings → General offers "Set a password" (a password field plus
  its confirmation), next to a clearly visible warning: "This password cannot be recovered. If you
  forget it, your encrypted data is permanently lost." Changing or removing an already-set
  password requires entering the current one first.
- **Functional requirements:**
  - The warning is shown before the password is set, not only after, so the user commits to it
    knowingly.
  - A mismatched confirmation, or a current-password check that fails when changing/removing it,
    is rejected with a clear message; nothing is changed either way.

##### CPP-03 - Action - Add encryption to `AppStorage` and the marker file

- **Type:** Feature.
- **Agent:** most-capable model / high effort — the encryption scheme itself (key derivation, the
  AEAD cipher, the marker/verification file) must be correct; a mistake here risks silent data
  loss.
- **Persisted data impact:** adds an unencrypted marker file (e.g. `security.json`) recording
  whether a password is set and the data needed to verify an attempt and derive the key (a salt
  and a verification token — never the password, never the derived key).
- **Pre-requisites:** CPP-02, LPR-06.
- **Context:** CPP-02 lets a user set a password; nothing reads/writes an encrypted file yet.
- **Functional description:** setting a password (CPP-02) re-encrypts every existing persisted
  slot and the database's content with it; removing it decrypts them back to plain content; every
  read and write goes through this module from here on.
- **Functional requirements:**
  - A password-based key derivation function (e.g. Argon2id) with a per-installation random salt,
    and an authenticated encryption cipher (e.g. AES-256-GCM), are used — exact parameters chosen
    for a reputable, current Rust crate rather than a bespoke scheme.
  - A wrong password is detected from the marker file's verification token before attempting to
    decrypt any real data (so a wrong attempt fails fast, with a clear "wrong password" message,
    not raw decryption garbage).
- **Technical details:** update `architecture.md`'s "what the app persists" section with this
  module and the marker file.

##### CPP-04 - Action - Verify that presets, themes and the database are encrypted

- **Type:** Precision (refines an existing task).
- **Agent:** capable model / medium effort — checks and wiring once CPP-03 exists; no behavior
  change when no password is set.
- **Pre-requisites:** CPP-03, LST-01, LPR-03, THM-02, THM-03.
- **Context:** presets, themes (through `AppStorage`) and the application's database (Story LST)
  were written before encryption existed.
- **Functional description:** no visible change when no password is set; once one is set, presets
  and custom themes are encrypted at rest like every other slot.
- **Functional requirements:**
  - Setting a password encrypts what was already saved, the database included.
  - A test fails when the app writes persisted content without going through the storage
    components.
  - Every existing automated test of Stories LST, LPR and THM still passes unchanged (behavior
    preserved).

##### CPP-05 - Action - Add the startup unlock prompt

- **Type:** Feature.
- **Agent:** capable model / medium effort — a blocking screen before the rest of the app renders.
- **Pre-requisites:** CPP-03.
- **Context:** a password can now be set (CPP-02/03), but the app doesn't yet ask for it when it
  starts.
- **Functional description:** if the marker file (CPP-03) says a password is set, the app shows a
  password prompt before any page renders; a correct entry unlocks the session (the derived key
  stays in memory only for as long as the app runs) and shows the app as normal; a wrong entry
  shows an error and allows retrying, with no limit that could lock the user out other than
  forgetting the password itself (which, per CPP-02's warning, is unrecoverable).
- **Functional requirements:**
  - No page, including Home, renders before a required unlock succeeds.
- **Technical details:** close out the General guide page (its stub) with the configuration
  path/password sections and their screenshots.

##### CPP-06 - Action - Show in the example application that its data is encrypted

- **Type:** Feature.
- **Agent:** capable model / medium effort — a status line, an end-to-end test and a walkthrough.
- **Pre-requisites:** CPP-05.
- **Context:** encryption is invisible in the app: nothing lets a user or a developer see that the
  application's data is protected.
- **Functional description:** with the example application, anyone can see that its data is
  readable without a password and unreadable with one.
- **Functional requirements:**
  - Settings → General says whether the data is encrypted, next to the data folder's path, with a
    button opening that folder.
  - An end-to-end test reads the example's elements file: the mock values are there without a
    password, none of them once one is set, they come back after unlocking, and the file is plain
    again once the password is removed.
  - The same test runs over the SQLite and PostgreSQL implementations.
  - The General guide page walks through it, with screenshots, and says what stays readable (such
    as file names, and whatever CPP-00 leaves in clear) and that the mock data shipped with the app
    is not secret.

##### CPP-07 - Action - Document the impacts of the database choice and of encryption on names

- **Type:** Precision.
- **Agent:** capable model / medium effort — checks each claim against the three implementations.
- **Pre-requisites:** CPP-06.
- **Context:** someone building an application from the template can't tell what their choice of
  database changes once a password is set, nor what remains readable.
- **Functional description:** before choosing a database, a developer knows what it implies; a user
  knows what a password protects.
- **Functional requirements:**
  - For JSON, SQLite and PostgreSQL, and for an application's own implementation, the
    documentation says: what is encrypted and what stays readable (names, sizes, dates, record
    counts, identifiers); what the database can no longer do (querying, sorting, indexing,
    constraints); the effect on performance and size; what setting, changing or removing the
    password does to existing data, interruptions included; what relocating the data folder moves;
    how to back up and restore; and, for a server, what is protected on the server, how its own
    password is kept and what several users or computers sharing it implies.
  - It lists every configuration and data file of the app: its name, what it holds, whether it is
    encrypted, and whether its name or its folder's name changes with a password. The unencrypted
    marker file and the logs are included.
  - The developer pages hold the database comparison and the file list; the user guide says in plain
    words what stays readable.
  - Each statement matches the behaviour, checked by CPP-06's tests or by trying it; a test fails
    when the app writes a file the list doesn't name.

#### Story NOT - Settings: Notifications

**Code:** template: the page in `template/frontend/src/`; the notification plugin is wired in
`template/backend/host/` (`Cargo.toml`, `src/lib.rs`, `capabilities/`). Repository: its JavaScript
package in the root `package.json`; `docs/en/guide/usage/features/notifications.md`.

##### NOT-01 - Action - Add the Notifications page with a dummy trigger

- **Type:** Feature.
- **Agent:** capable model / medium effort — one page wired to `tauri-plugin-notification`'s
  documented permission flow.
- **Pre-requisites:** SET-01.
- **Context:** `/settings/notifications` is still an empty stub; the app has no notification
  capability yet.
- **Functional description:** Settings → Notifications has one "Send a test notification" button;
  it checks/requests the OS notification permission, then shows a native notification with
  placeholder text ("`<app name>` — Test notification" / "This is a dummy notification."),
  reporting whether it was sent.
- **Functional requirements:**
  - If permission is denied, the button's area explains it instead of silently doing nothing.
  - The notification capability is declared in the app's Tauri capabilities file.
- **Technical details:** `tauri-plugin-notification`'s `isPermissionGranted()` /
  `requestPermission()` / `sendNotification()`. Note, where relevant (e.g. the local-usage docs),
  that Windows only shows notifications for an **installed** app, not a `dev`/local run, per the
  plugin's own documented limitation. Close out the Notifications guide page (its stub) with
  its screenshot.
- **Out of scope:** any notification preference beyond this single test button (e.g. per-event
  toggles) — this page is a placeholder a concrete project extends with its own notification
  settings.

#### Story BGT - Settings: Background Tasks

Ships a generic background task runner — one task at a time, schedulable, with a history. The
template provides no task: the two dummy tasks of this application are declared in its folder
(AC-03), after the pattern of animonitor's Background Tasks page
(Running/Queued/Planned/History tabs, a configurable history retention with a purge button). A
concrete project replaces them with its own, through the same registry.

**Code:** template: the runner, schedules and history in `template/backend/plugin/`; the pages in
`template/frontend/src/`. Repository: the two dummy tasks in `app/` (AC-03);
`docs/en/guide/usage/features/background-tasks.md`.

##### BGT-00 - Refinement - Design the task model, the one-at-a-time runner and its persistence

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — the run/queue/schedule/history data model is
  shared by every later task of this Story and by whichever real tasks a project adds later.
- **Pre-requisites:** CPP-03, AC-03.
- **Context:** nothing executes, queues or schedules a background task yet.
- **Functional description/requirements this Refinement settles, building BGT-01..06:**
  - A `BackgroundTaskDefinition` registry entry, in Rust: `{ key, label, description, run(options,
    on_progress) }`, as AC-03 declares it; tasks run in the backend, not in the window; the application folder holds two, clearly documented as
    placeholders, and the template none: a
    **Dummy quick task** (resolves after a couple of seconds, one or two progress steps) and a
    **Dummy long task** (several steps over roughly ten seconds, to exercise the progress UI).
  - A `TaskSchedule`: **Manual only** (the default), a **one-time** run at a chosen date/time, or
    **repeating** every N minutes/hours/days/weeks — the same shape as animonitor's
    `TaskFrequency`, without its app-start/app-close kinds (not requested here).
  - A `TaskRun`: queued → running → succeeded/failed, with a log of its progress steps; tasks run
    strictly **one at a time**; a run requested while one is active is queued, not started, and
    runs in request order; a schedule missed while the app was closed runs once at the next
    start.
  - History is kept for a configurable number of days (default 5, 1 to 365), purged automatically
    at startup and hourly, plus a "Purge now" button — mirroring animonitor's history retention.
  - Everything this Story persists (schedules, history) is written through `AppStorage`
    (Story CPP), encrypted at rest whenever a password is set.
  - Builds BGT-01 (registry + runner), BGT-02 (persistence), BGT-03 (the page shell + Queued/
    Planned/History tabs), BGT-04 (each task's own subpage with its three tabs), BGT-05 (live
    progress), BGT-06 (docs), each an `Action` task.

##### BGT-01 - Action - Add the task registry and the one-at-a-time runner

- **Type:** Feature.
- **Agent:** capable model / medium effort — a Rust queue/runner for the application's tasks.
- **Pre-requisites:** BGT-00.
- **Context:** no task can be defined or run yet.
- **Functional description:** requesting either dummy task's run queues it if another is already
  running, else starts it immediately; only one ever runs at a time.
- **Functional requirements:**
  - A Tauri command lists the registered tasks (key, label, description) and another requests a
    run (with its options, none needed for the dummies).
  - Each dummy task's run reports a couple of human-readable progress steps as it goes (e.g.
    "Step 1 of 3…").

##### BGT-02 - Action - Persist schedules and run history

- **Type:** Feature.
- **Agent:** capable model / medium effort — persistence plus the purge job, following
  animonitor's `task-history.ts` pattern.
- **Persisted data impact:** adds the schedules and history slots (written through `AppStorage`,
  Story CPP); no migration needed (first version).
- **Pre-requisites:** BGT-01, CPP-03.
- **Context:** a run (BGT-01) and a schedule only live in memory so far; both disappear on
  restart.
- **Functional description:** a saved schedule and every run's history survive an app restart;
  History keeps entries for the configured number of days (default 5), purged at startup,
  hourly, and on demand ("Purge now").
- **Functional requirements:**
  - The retention setting (1–365 days) is itself persisted and editable from the History tab
    (BGT-03).
  - Each schedule has a stable identifier and a modification date, and a deletion is recorded, for
    Story SYN's merge.

##### BGT-03 - Action - Build the Background Tasks page and its three cross-task tabs

- **Type:** Feature.
- **Agent:** capable model / medium effort — a list page plus three tabs aggregating across
  tasks.
- **Pre-requisites:** BGT-02.
- **Context:** `/settings/background-tasks` is still an empty stub.
- **Functional description:** the page lists the two available tasks (name, description, a link
  to its own subpage), then three tabs, each tagged with its count: **Queued** (the running task,
  if any, plus every one waiting behind it, in order), **Planned** (every saved schedule, across
  both tasks, each naming its task), **History** (every past run, across both tasks, newest
  first, with the retention setting and "Purge now").
- **Functional requirements:**
  - Each History entry shows its task, when it ran, whether it succeeded or failed, and its
    progress log.

##### BGT-04 - Action - Build each task's own subpage

- **Type:** Feature.
- **Agent:** capable model / medium effort — a nested route reusing BGT-03's tab components,
  filtered to one task.
- **Pre-requisites:** BGT-03.
- **Context:** a task can only be seen from the aggregated tabs so far, never on its own.
- **Functional description:** clicking a task from the list opens its own page
  (`/settings/background-tasks/:key`) with three tabs: **Task definition** (its name, description
  and a "Run now" button), **Plannification** (this task's own schedules: add, edit, remove a
  frequency), **History** (this task's own past runs only).
- **Functional requirements:**
  - "Run now" here behaves exactly like BGT-01's run request (queued if another task is active).

##### BGT-05 - Action - Show live progress

- **Type:** Feature.
- **Agent:** capable model / medium effort — Tauri events from the Rust runner to the frontend.
- **Pre-requisites:** BGT-01, BGT-03.
- **Context:** a running task's progress (BGT-01) isn't shown anywhere live yet; the UI only
  learns about it once it's finished, in History.
- **Functional description:** while a task runs, its entry in the Queued tab (and on its own
  subpage) shows its current progress step, updating without a page reload.
- **Functional requirements:**
  - The Rust runner emits a Tauri event per progress step; the frontend listens for it and
    updates only the running task's row/page.

##### BGT-06 - Action - Document and screenshot Background Tasks

- **Type:** Feature.
- **Agent:** small/fast model / low effort — documentation following BGT-01..05.
- **Pre-requisites:** BGT-04, BGT-05.
- **Context:** the Background Tasks guide page (its stub) is still a stub.
- **Functional description:** the guide page explains the two dummy tasks are placeholders, the
  Queued/Planned/History tabs, a task's own subpage, and that a concrete project adds its own
  tasks through the same registry (BGT-00's design).
- **Functional requirements:**
  - Screenshots: the page's task list, the three tabs, and a task's own subpage.

#### Story LOG - Settings: Logs

**Code:** template: storing, searching and clearing in `template/backend/plugin/`; the page in
`template/frontend/src/`. Repository: `docs/en/guide/usage/features/logs.md`.

##### LOG-00 - Refinement - Design the log storage and query model

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — the storage/query shape (and its encryption) is
  shared by every later task of this Story and by whatever the backend ends up logging.
- **Pre-requisites:** CPP-03, LLM-02.
- **Context:** the backend has no stored, queryable logs yet (Story LLM provides the logger and its
  levels); nothing can be searched, filtered or
  cleared.
- **Functional description/requirements this Refinement settles, building LOG-01..04:**
  - A `LogEntry`: `{ timestamp, level, target, message }`; the Rust backend's own logging (its
    commands, Story BGT's task runs included) writes through it, replacing any ad hoc
    `println!`/`eprintln!` use.
  - Log entries are written through `AppStorage` (Story CPP): encrypted at rest once a password
    is set, plain otherwise — "logs" is explicitly one of the things the password's warning
    (CPP-02) says are protected.
  - Two Tauri commands are the only access point: `search_logs(pattern, from, to)` and
    `clear_logs(mode)` (`mode` being "all" or "older than a given date/time"); the frontend never
    reads the log file(s) directly.
  - Builds LOG-01 (backend logging + commands), LOG-02 (search + range UI), LOG-03 (clear-logs
    UI), LOG-04 (docs), each an `Action` task.

##### LOG-01 - Action - Add structured backend logging and the query/clear commands

- **Type:** Feature.
- **Agent:** capable model / high effort — wires logging across the whole Rust backend, not just
  one page.
- **Pre-requisites:** LOG-00.
- **Context:** no log entry exists anywhere yet.
- **Functional description:** every backend log (including Story BGT's task progress/results) is
  recorded as a queryable `LogEntry`; `search_logs`/`clear_logs` (LOG-00) work against it.
- **Functional requirements:**
  - `search_logs` returns entries within the given datetime range whose message matches the given
    pattern (no pattern: every entry in range), newest first.

##### LOG-02 - Action - Build the search and datetime range UI

- **Type:** Feature.
- **Agent:** capable model / medium effort — mirrors LST-03's regex-search convention for
  consistency.
- **Pre-requisites:** LOG-01.
- **Context:** `/settings/logs` is still an empty stub.
- **Functional description:** a regex search input (same case-insensitive-regex,
  invalid-expression-shows-nothing-and-is-flagged convention as the List page's search, LST-03)
  and a datetime range (from/to), defaulting to the **last 10 minutes to now**, narrow the shown
  log entries; an empty result (no match in range) says so explicitly.
- **Functional requirements:**
  - Both range bounds are editable (so a user can widen or move the window); "now" for the default
    upper bound is computed when the page opens, not continuously updated while it's open.

##### LOG-03 - Action - Add the clear-logs action

- **Type:** Feature.
- **Agent:** capable model / medium effort — one destructive action with two modes.
- **Pre-requisites:** LOG-01.
- **Context:** logs accumulate forever so far; there is no way to remove them.
- **Functional description:** a "Clear logs…" button opens a dialog with two mutually exclusive
  choices — **Delete all logs** or **Delete logs older than** a chosen date/time — and a
  confirmation step (destructive, no undo).
- **Functional requirements:**
  - Clearing logs never blocks or fails ongoing logging (a log written during the operation isn't
    lost).

##### LOG-04 - Action - Document and screenshot Logs

- **Type:** Feature.
- **Agent:** small/fast model / low effort — documentation following LOG-01..03.
- **Pre-requisites:** LOG-02, LOG-03.
- **Context:** the Logs guide page (its stub) is still a stub.
- **Functional description:** the guide page covers the search/range filters, their defaults, and
  the two clear-logs modes.
- **Functional requirements:**
  - Screenshot: the Logs page with a search and a narrowed range applied.

#### Story SYN - Settings: Sync

A Settings page, Sync, keeps the application's configuration and data in step with a remote copy,
which is an export file (Story IEX). This first iteration handles a file on a server, over SSH
(SFTP) or FTP, and a file on Google Drive. Other destinations can be added later behind the same
interface. It is a template feature.

Sync is automatic and merges both sides item by item. Every synchronized item therefore has a
stable identifier and a modification date, and a deletion leaves a record, from the first version
of each kind of data (LST-01, LPR-03, THM-03, BGT-02).

The template provides the components (page, merge engine, SFTP/FTP and Google Drive destinations,
and the sync run itself). The application decides which destinations it offers, and whether it
syncs automatically by declaring the sync background task in its folder; the template declares no
task. This application offers both destinations and declares the task.

**Code:** template: the page in `template/frontend/src/`; the engine, destinations and credentials
in `template/backend/plugin/`; a third-party plugin is wired in `template/backend/host/`; any
server its tests need in CI in `.github/workflows/template-ci.yml`. Repository: the application's
Google client (SYN-03) in `app/`; the guide page and its entry in `docs/.vitepress/config.mts`
(SYN-05).

##### SYN-00 - Refinement - Design the sync flow, the destinations and the credentials

- **Type:** Feature.
- **Agent:** most-capable model / high effort — merging, remote data, secrets and a risk of losing changes.
- **Pre-requisites:** IEX-05.
- **Context:** data stays on one computer.
- **Functional description/requirements this Refinement settles, building SYN-01..05:**
  - One interface for a destination (test, read, write, the remote file's date and version), so
    another can be added.
  - How the application chooses its destinations and declares the sync task from the template's
    components; without any destination, there is no Sync page.
  - The merge, item by item: additions, changes and deletions from both sides are combined. When
    one item changed on both, the newest change wins and the other version is kept and can be
    restored; a deletion against a later change keeps the item. Settles how settings are split into
    items, clocks that differ between computers, how long deletion records are kept, and data
    written by another version of the application.
  - Sync runs at start, at exit, on a schedule and on demand; a remote file changed by another
    computer during a sync is not overwritten.
  - Where credentials and tokens are kept, with and without an application password; they are never
    exported, logged or committed.
  - Builds SYN-01 (page and merge engine), SYN-02 (SFTP and FTP), SYN-03 (Google Drive), SYN-04
    (automatic sync), SYN-05 (documentation), each an `Action` task.

##### SYN-01 - Action - Add the Sync page and the merge engine

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — a merge that must never lose data.
- **Pre-requisites:** SYN-00, SET-01.
- **Persisted data impact:** adds the sync settings and the state of the last sync, in
  `AppStorage`; no migration needed.
- **Context:** there is no Sync page.
- **Functional description:** the page chooses a destination among those the application offers,
  says what it synchronizes, tests the connection, syncs on demand and shows the last result.
- **Functional requirements:**
  - The remote file can be protected with a password, as IEX-05; the page warns when it is not.
  - Both sides are merged as SYN-00 designs, through the storage interface; merging twice changes
    nothing, and two computers syncing in turn end with the same content.
  - Before a merge changes local data, a copy of it is kept; the page lists the versions a merge set
    aside and restores them.
  - Tests cover additions, changes, deletions and each conflict, from two simulated computers.
  - An interrupted or failed sync leaves both sides usable, and says why.

##### SYN-02 - Action - Add the SFTP and FTP destinations

- **Type:** Feature.
- **Agent:** capable model / high effort — network protocols and their security.
- **Pre-requisites:** SYN-01.
- **Context:** the engine has no destination.
- **Functional description:** the user gives a server, a path and credentials.
- **Functional requirements:**
  - SFTP accepts a password or a key file, and checks the server's host key: an unknown one is
    confirmed by the user, a changed one is refused.
  - FTP uses TLS (FTPS) by default; plain FTP needs an explicit choice, with a warning that the
    password and the data travel readable.
  - The remote file is replaced only once the new one is fully written.
  - Tests run against disposable local servers.

##### SYN-03 - Action - Add the Google Drive destination

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — sign-in in the system browser and token storage.
- **Pre-requisites:** SYN-01.
- **Context:** only servers can be used.
- **Functional description:** the user signs in to Google in their browser and chooses to sync to
  their Drive; signing out forgets the access.
- **Functional requirements:**
  - Sign-in uses OAuth for installed applications with PKCE, asking only for access to the files
    the application creates.
  - Each application uses its own Google client, given in the application folder or at build time;
    the template ships none. Without one, the destination is not offered.
  - A refused or expired access asks to sign in again, without losing data.
  - Tests use a stand-in for Google's service.
- **Technical details:** the owner creates the Google Cloud project and client by hand; document the
  steps, including Google's review requirements.

##### SYN-04 - Action - Sync automatically

- **Type:** Feature.
- **Agent:** capable model / medium effort — a background task built from the template's sync run.
- **Pre-requisites:** SYN-02, SYN-03, BGT-02, NOT-01.
- **Context:** syncing is manual only.
- **Functional description:** once a destination is set, sync runs at start, at exit and on a
  schedule, shown in Background Tasks, and can be paused.
- **Functional requirements:**
  - The template provides the sync run as a component; the task itself is declared in the
    application folder, here by this application. Without it, sync is on demand only.
  - It never blocks using the application; a sync at exit that can't finish in a short time is left
    for the next start.
  - Offline or failed syncs are retried and reported as notifications (Story NOT), without
    repeating the same one.

##### SYN-05 - Action - Document and screenshot Sync

- **Type:** Precision.
- **Agent:** small/fast model / low effort — documentation following SYN-01..04.
- **Pre-requisites:** SYN-04.
- **Context:** Sync has no guide page.
- **Functional description:** the guide explains each destination, what is synchronized, conflicts,
  the password protection and what stays readable on the remote side.
- **Functional requirements:**
  - Screenshots of the page for each destination, with made-up values.

#### Story ABT - About Page

The template provides an About page that an application builds on: the application's page uses it,
gives it the information it requires and may add its own content.

**Code:** template: the page, its contract, the update checks and the changelog in
`template/frontend/src/` (and `template/backend/plugin/` for Rust code). Repository: the application's
page in `app/frontend/src/`, replacing the template's `about`;
`docs/en/guide/usage/features/about.md`.

##### ABT-01 - Action - Build the template's About page and the application's

- **Type:** Feature.
- **Agent:** capable model / medium effort — a page with a typed contract and its first user.
- **Pre-requisites:** NAV-03.
- **Context:** `/about` is still an empty placeholder (Story NAV).
- **Functional description:** the About page shows the application's icon, name, description and
  version, with links to its repository, its releases and its documentation.
- **Functional requirements:**
  - The template's page requires, as a typed contract: name, description, icon, repository path,
    releases address, documentation address, author and license. A missing one fails the type check.
  - The application's page, in the application folder, provides them and may add content; nothing in
    the template's page names this application.
  - The values come from `app.identity.json`, and the name and version from Tauri's
    `getName()`/`getVersion()`; none is typed a second time.
  - Later tasks of this Story (updates, changelog) read the addresses from this contract.
  - Tests render the page with another application's values.

##### ABT-02 - Refinement - Design the update check/install flow across platforms

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — desktop can self-replace, Android (and a
  from-source build) can't; getting the per-platform UI branch right needs one clear rule.
- **Pre-requisites:** ABT-01, WPB-02 (the portable Windows version doesn't update itself).
- **Context:** `tauri-plugin-updater` (Story REL) covers Linux/Windows/macOS only; Android has
  no equivalent self-update mechanism (Google Play, or a sideloaded APK's own check, handles it
  instead, per [DECISIONS.md](./DECISIONS.md) section 3).
  Determine whether `window` can actually self replace (an AppImage in a writable location, an
  installed Windows app, a macOS `.app` the user can write to) similarly to the inspiration
  projects' `canSelfInstall` check.
- **Functional description/requirements this Refinement settles, building ABT-03..06:**
  - On platforms `tauri-plugin-updater` supports and that can self-replace, the page offers
    **Update and restart**; on Android, or a desktop build that can't self-replace (e.g. run from
    source), it offers **See the release** (a link to the GitHub release page) instead.
  - Builds ABT-03 (auto-check), ABT-04 (manual check), ABT-05 (changelog display), ABT-06
    (install/see-release action), each an `Action` task.

##### ABT-03 - Action - Add the automatic update check

- **Type:** Feature.
- **Agent:** capable model / medium effort — a startup + periodic check against the signed
  manifest.
- **Pre-requisites:** ABT-02.
- **Context:** nothing checks for an update unless asked.
- **Functional description:** the app checks for an update when it starts, and again on a fixed
  interval while it stays open; while a newer release is known, an "Update" tag follows "About" in
  the sidebar and the About page shows that release without asking again.
- **Functional requirements:**
  - The check reads `tauri-plugin-updater`'s configured (signed) manifest; a failed check (e.g.
    offline) is silent at startup, shown only when the user asks explicitly (ABT-04).

##### ABT-04 - Action - Add the manual "Check for updates" button

- **Type:** Feature.
- **Agent:** small/fast model / low effort — one button reusing ABT-03's check.
- **Pre-requisites:** ABT-03.
- **Context:** the user can't force an immediate check yet.
- **Functional description:** a "Check for updates" button on the About page runs the same check
  as ABT-03 immediately, showing its result (up to date, a newer release found, or the failure
  reason) right there.

##### ABT-05 - Action - Show the changelog since the current version

- **Type:** Feature.
- **Agent:** capable model / medium effort — fetches and filters the GitHub Releases list.
- **Pre-requisites:** ABT-03.
- **Context:** the request specifically asks for the changelog **since the current version**, not
  only the latest release's notes.
- **Functional description:** once a newer release is known, the About page lists every release
  newer than the currently running version (each with its own notes/changelog section), not only
  the very latest one, so a user several versions behind sees everything that changed.
- **Functional requirements:**
  - Releases are fetched from the GitHub Releases API, filtered to those whose version is newer
    than the current one (semantic version comparison), newest first.

##### ABT-06 - Action - Add the install/see-release action

- **Type:** Feature.
- **Agent:** capable model / medium effort — the platform-branching action ABT-02 designed.
- **Pre-requisites:** ABT-02, ABT-05.
- **Context:** a newer release is known (ABT-03) and its changelog shown (ABT-05), but nothing
  lets the user act on it yet.
- **Functional description:** per ABT-02's rule, the page offers either **Update and restart**
  (downloads and installs the update via `tauri-plugin-updater`, then restarts the app, settings
  kept) or **See the release** (opens the GitHub release page in the system browser).
- **Technical details:** close out the About guide page (its stub) with its screenshot.

### 2.5 - Priority 5 — Platform reach and signed updates

#### Story AND - Android Platform Support

**Code:** template: `.github/workflows/template-ci.yml` and `template-release.yml`,
`template/actions/setup-android/`, `template/template.mk` and the responsive pass of
`template/frontend/src/`. Repository: the generated Android project (Tauri writes it in
`template/backend/host/gen/android/`, inside the template: AND-00 settles where it goes), the
responsive pass of `app/frontend/src/` and `docs/en/`.

##### AND-00 - Refinement - Review the app for Android-specific gaps

- **Type:** Feature.
- **Agent:** most-capable model / medium effort — a focused audit across every Story above, not a
  rewrite.
- **Pre-requisites:** every Story of sections 2.2–2.4 (the application's pages must exist before
  auditing them for a phone-sized viewport and touch input).
- **Context:** every page/Story above was built and screenshotted for a desktop window; Android
  wasn't considered yet, beyond ABT-02's platform branch for updates.
- **Functional description/requirements this Refinement settles, building AND-01..05:**
  - Lists every desktop-only assumption found (window chrome, hover-only interactions, the
    update flow already handled by ABT-02, any desktop-only Tauri plugin used).
  - Builds AND-01 (project init), AND-02 (responsive pass), AND-03 (CI + release wiring), AND-04
    (docs), each an `Action` task.
- **Out of scope:** iOS — tracked as a documented roadmap idea
  (`docs/en/contributing/roadmap.md`), not a Story, per
  [DECISIONS.md](./DECISIONS.md) section 1.

##### AND-01 - Action - Initialize the Android project

`make build-android` exists and always fails with a message naming Story AND: replace it.

- **Type:** Feature.
- **Agent:** capable model / medium effort — `tauri android init` plus icon generation.
- **Pre-requisites:** AND-00.
- **Context:** no Android project exists yet; `tauri android init` generates one from the existing
  `template/backend/host/` configuration; what it generates there belongs to the application, so it
  must not stay inside `template/`.
- **Functional description:** `make run-android`-equivalent (`tauri android dev`) opens the app on
  an emulator or a connected device, showing the same pages as desktop.
- **Functional requirements:**
  - `tauri icon` generates the Android icon set from the release icon (Story MEI); the Android
    `minSdk` is Tauri's documented minimum Android API level at the time this task is executed
    (check [Tauri's prerequisites](https://v2.tauri.app/start/prerequisites/);
    [DECISIONS.md](./DECISIONS.md) section 1).
  - A new Make target (`run-android`/`build-android`) is added, alongside the existing ones
    (Story MDW).

##### AND-02 - Action - Make the pages usable on a phone-sized viewport

- **Type:** Feature.
- **Agent:** capable model / high effort — a responsive pass across every existing page.
- **Pre-requisites:** AND-01.
- **Context:** every page was built and tested at a desktop window size only; the sidebar, the
  List page's toolbar and the Filter/Sort/View popovers likely don't fit a phone screen as built.
- **Functional description:** on a narrow viewport, the sidebar collapses into a reachable
  (e.g. bottom or hamburger) navigation, and the List page's controls (search, filter, sort, view,
  selection, presets) remain fully usable with touch input and no horizontal overflow.
- **Functional requirements:**
  - No functional requirement of any earlier Story is dropped on Android: every feature (search,
    filters, sort, view, multi-select/actions, presets, Settings, About) works there, laid out
    for the smaller screen.
- **Out of scope:** a dedicated phone-only redesign beyond what responsiveness requires; the
  desktop layout stays the default above the breakpoint this task defines.

##### AND-03 - Action - Wire Android into CI and the release workflow

- **Type:** Feature.
- **Agent:** capable model / medium effort — extends the existing CI and release matrix.
- **Pre-requisites:** AND-02.
- **Context:** The CI and release workflows already reserve an Android job (using the
  `setup-android` action); this task makes it build the real app instead of a stub.
- **Functional description:** every pull request's CI produces an installable debug APK as a
  workflow artifact; every release attaches a release APK/AAB to the GitHub release, the same way
  the other three platforms do.
- **Functional requirements:**
  - The release workflow's Android artifact is unsigned/debug-signed by default, clearly labeled
    as such in the release notes: real Play Store signing is a concrete project's own secret to
    add (per [DECISIONS.md](./DECISIONS.md)), not something this template can supply.

##### AND-04 - Action - Document Android

- **Type:** Feature.
- **Agent:** small/fast model / low effort — documentation, following AND-01..03.
- **Pre-requisites:** AND-03.
- **Context:** `local-usage.md` and the Installation guide page don't mention Android yet.
- **Functional description:** a contributor finds Android's prerequisites and commands in
  `local-usage.md`; a user finds how to install the APK/AAB in the Installation guide page
  , including that self-update doesn't apply there (About page shows "See the release").

#### Story REL - Release Process

Releases are published unsigned until the repository's owner sets up the update signing key.

**Code:** template: `.github/workflows/template-release.yml` and
`template/scripts/updater-*.mjs`, and the plugin in `template/backend/host/`. Repository: the
public key in `app/backend/tauri.app.conf.json`, the
JavaScript bindings in the root `package.json`, the secrets in GitHub's settings and
`docs/en/contributing/`.

##### REL-03 - Action - Set up signed desktop auto-updates

- **Type:** Feature.
- **Agent:** capable model / medium effort — following `tauri-plugin-updater`'s documented setup.
- **Pre-requisites:** ABT-06, to verify that an installed app accepts an update.
- **Context:** nothing lets an installed desktop app check for or install an update yet (needed by
  Story ABT).
- **Remaining:** the code and workflow are written. The repository's owner generates the keypair
  (see "Desktop auto-update signing" in `docs/en/contributing/dev-workflow.md`); then verify that a
  release attaches the signatures and `latest.json`, and that an installed app accepts the update.
  No signed build has run yet. The first release ships unsigned, so this is done on a later one.
- **Functional description:** a release publishes everything an installed desktop app needs to
  discover and install the next release itself.
- **Functional requirements:**
  - `tauri-plugin-updater` is added to `template/backend/host/` (desktop targets only) and its JS bindings to
    the frontend.
  - A signing keypair is generated once (`tauri signer generate`); the public key is committed to
    `tauri.conf.json`'s updater plugin config, the private key is stored only as a repository/
    environment secret, never committed.
  - `bundle.createUpdaterArtifacts` is enabled so each desktop build produces its signed update
    bundle and signature alongside the normal package; the release workflow uploads them too and
    publishes (or updates) the static update-manifest JSON the plugin reads, pointing at this
    release's assets.
- **Out of scope:** Android, which has no equivalent in this plugin; Story ABT handles that
  platform difference in its own UI.
