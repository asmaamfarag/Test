# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Flowlane** — a Kanban project-management web app built with Vite and plain JavaScript (no framework). Source is three files:

- [index.html](index.html) — markup and the SVG icon sprite; loads `/src/main.js` as an ES module
- [src/styles.css](src/styles.css) — all styles (imported from `main.js`)
- [src/main.js](src/main.js) — all app logic

`public/` holds static assets served as-is (`favicon.svg`). No tests or linter. The only runtime external dependency is Google Fonts (Inter, Sora). [kanban.html](kanban.html) is the original single-file version, kept for reference only — it is no longer the app; make changes in `index.html`/`src/`.

`Claude-Code-Playbook/` is a separate cloned git repo (github.com/ahmedatif-meska/Claude-Code-Playbook) holding a `sanity-check` skill and design-inspiration screenshots (`Default inspiration designs/`). It is not part of the app. The top-level folder itself is not a git repo.

## Running

```powershell
npm install        # once
npm run dev        # dev server with hot reload at http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve the built dist/
npm run deploy     # build with base /Test/ and push dist/ to the gh-pages branch
```

**Hosting:** GitHub Pages at https://asmaamfarag.github.io/Test/, served from the `gh-pages` branch of `asmaamfarag/Test` (source on `main`). Deploys are manual via `npm run deploy`, which builds locally, so it uses the Supabase values in your local `.env`. There is no CI workflow, because the local `gh` token lacks the `workflow` scope (`gh auth refresh -s workflow` would allow adding one). The `/Test/` base path is set only in the deploy script; dev stays at `/`.

`.claude/launch.json` defines `flowlane-dev` (port 5173) for the in-app browser preview. Opening `index.html` straight from disk won't work — it needs the dev server (ES module + CSS import). To verify changes, exercise the feature in the browser and check the console; there is no automated test suite.

To start from fresh seed data, clear the `flowlane:v1` key from localStorage (DevTools → Application → Local Storage), then reload.

## File layout

Each file is split into numbered, banner-commented sections — find code by section, not by scrolling:

- **CSS** (`src/styles.css`): 1 design tokens (CSS variables; dark theme overrides on `html[data-theme="dark"]`) → 2 base → 3 app shell → 4 top header → 5 pages/dashboard/toolbar → 6 board/cards → 7 modals/menus/toasts → 8 responsive (breakpoints 1080 / 860 / 520px).
- **Markup** (`index.html`): inline SVG `<symbol>` icon sprite (`#i-*`, used via `<use href="#i-name">`), sidebar, topbar, `#page-home`, `#page-board`, then overlays (task modal, archive, shortcuts), `#menu`, `#toasts`.
- **JS** (`src/main.js`, an ES module — strict mode, nothing is global, so functions aren't reachable from the DevTools console): 1 constants → 2 storage → 3 state + seed → 4 utilities → 5 persistence/undo → 6 toasts → 7 filter/sort → 8 rendering → 9 floating menu → 10 task modal → 11 task actions → 12 column actions → 13 drag & drop → 14 overlays/archive → 15 import/export → 16 event wiring → 17 keyboard shortcuts → 18 init.

## Architecture

**State.** One global `state` object: `{ activeBoardId, theme, me, boards: [{ id, name, columns: [{id,title,collapsed}], tasks: [...], activity: [...] }] }`. Tasks reference columns by `colId`; a task's order within a column is its order in `board().tasks` (a flat array for the whole board). `ui` holds transient view state (current page, search, filters, sort) and is never persisted. Members (`MEMBERS`) and labels (`LABELS`) are hard-coded constants, not state.

**Mutation pattern — follow it for every state change:**
```js
pushUndo();            // snapshot whole state as JSON (max 30) for Ctrl+Z
/* mutate state */
commit('did <b>' + esc(title) + '</b>');   // log activity (optional), debounced save, renderAll()
```
`commit()` re-renders everything (`renderChrome` + `renderDashboard` + `renderBoard`) via `innerHTML` string templates — there is no diffing or component model. Event handlers are delegated on `#board` and the modal containers, so re-rendering never needs listeners re-attached.

**XSS:** activity text and toast messages are inserted as HTML. Always wrap user-provided strings (titles, names, comments) with `esc()` when building them.

**Persistence.** `Store` (section 2 of `main.js`) uses Supabase when `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are set in `.env` (see `.env.example`; Vite needs a dev-server restart after editing it), and always also writes `localStorage` key `flowlane:v1` as an offline copy and fallback. If Supabase fails (network, auth), it warns once, toasts, and stays local-only for the rest of the session. Saves are debounced 250 ms and flushed on `pagehide`.

**Supabase** (project "New Test", ref `sciqaqrpisktillbvasp`; client in [src/supabase.js](src/supabase.js)). Each browser signs in with **anonymous auth** — this must stay enabled in the dashboard (Authentication → Sign In / Providers → Anonymous sign-ins). The whole workspace `state` is stored as one `jsonb` row per user in `public.flowlane_state (user_id uuid pk default auth.uid(), data jsonb, updated_at)`. RLS limits every operation to `auth.uid() = user_id`; `anon` has no table grants. Consequence: data is private per browser and does not follow the user to another device; clearing site data creates a new anonymous user. Schema changes go through Supabase migrations (MCP `apply_migration`), not ad-hoc SQL. On load, `normalise()` fills in missing fields and falls back to `seed()` — when adding a new task/board field, add its default there so older saved data keeps working.

**Column semantics.** Columns are user-defined; `kindOf(col)` classifies each one as `todo` / `progress` / `done` by matching its title (e.g. "done", "review", "backlog"), falling back to position (first = todo, last = done). Dashboard stats, `isDone()` and overdue highlighting all depend on this.

**Task modal.** Editing works on a deep-copied `draft`; changes to the real task happen only in `saveTaskModal()`. Checklist/labels/attachments/comments mutate `draft` directly and re-render their section. Attachments store only name + size — files are never uploaded.

**Drag & drop.** Native HTML5 DnD. Cards reorder within/across columns via a shared `.placeholder` element; the drop index is computed among visible cards and applied by `moveTask()`. Columns become draggable only while the pointer is down on the column header (`pointerdown` sets `draggable=true`). When a sort other than "manual" is active, the manual order still changes but isn't shown.

**Floating menu.** `openMenu(x, y, items)` is the one context-menu/dropdown primitive; items are `{label, icon, onClick, danger, check}`, `{sep:true}`, `{header}`, or `{note}`.

**Narrow screens.** Below 860px the sidebar becomes an off-canvas drawer and `placeSwitcher()` physically moves the `#boardSwitcher` `<select>` from the topbar into the active page's `[data-slot]`.

**Unwired code.** `exportBoard()` / `importBoard(file)` exist but no UI calls them (their header buttons were removed).

## Conventions

- Style with existing CSS variables (`--purple`, `--s1..s6`, `--r-*`, `--sh-*`) so dark mode keeps working; new colours need a dark override in the `html[data-theme="dark"]` block.
- New icons go in the SVG sprite as `<symbol id="i-…" viewBox="0 0 24 24">` using stroke paths (`.icon` sets stroke, no fill).
- New keyboard shortcuts go in section 17 of `main.js` **and** in the `#kbdOverlay` list in `index.html`.
- IDs come from `uid(prefix)` (`b_`, `c_`, `t_`, `k_` checklist, `m_` comment, `a_` attachment/activity).
