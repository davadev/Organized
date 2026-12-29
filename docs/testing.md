# Testing and compatibility

Use Node 24 and npm >=11.10. Install with `npm ci`. Dependencies are lockfile-pinned; install scripts are denied and new resolutions have a 14-day minimum age. Obsidian 1.13.1 types are pinned because its CodeMirror peer versions match the project's pinned editor packages; accepting a newer caret currently selects incompatible peers.

CI and release assert the actual Node/npm versions before installation (`npm run check:toolchain`). The public community-plugin registry was checked on 2026-10-31: neither the ID `organized` nor the name `Organized` was present among 9,748 entries. This is a point-in-time uniqueness check, not a reserved directory name or community submission.

Run build, lint, CSS lint, tests/coverage, dead-code, cloud lint parity and the strict release guard. Browser jobs run separately from deterministic tag publication. The shared browser harness mounts the actual inspector and stylesheet under Chromium and WebKit at narrow widths, in light/dark and RTL; its overflow canary must fail.

Browser CI uses supported Ubuntu 24.04: Playwright 1.58.2 cannot install its system dependencies on the newer Ubuntu 26.04 `ubuntu-latest` runner. This is confined to layout jobs; the browser-free validation/release jobs remain on `ubuntu-latest`. Review this compatibility pin with the next Playwright update, rather than weakening or skipping browser checks.

## Whole-journey test

`src/tests/journey.dom.test.ts` drives the real plugin in a throwaway in-memory vault through one person's whole life with it: install and the onboarding card, migration of an old task note, converting todos, description, priority, time and projects, a restart that must write nothing, a todo becoming a standalone note that is then renamed, and the Retire window with Undo. It runs with the normal tests in about a tenth of a second. Real Obsidian behaviour (link updates on rename, `generateMarkdownLink`) is only imitated, so the manual checklist below still applies.

## Manual beta checklist (isolated development vault only)

1. Install the tagged assets via BRAT, or copy the three assets into `.obsidian/plugins/organized/`. Restart.
2. Confirm startup and ordinary navigation do not create/mutate notes.
3. Set matching daily-note folder/format; understand the default-on auto-forward toggle before opening today's note.
4. Type `- [ ] `, search/create/cancel in the native picker; choose **Keep as regular todo** and confirm the checkbox remains unlinked and typing its text does not ask again. Test task titles containing `[[wikilinks]]` and `[Markdown links](https://example.com)` in the picker and inspector, and verify clicking a link does not select the task card. Paste a block and verify no picker appears. Test stale-context cancellation.
5. Try all planned markers, independent timers, recurrence, project links, scheduling/rescheduling, historical propagation and undo after a concurrent edit.
6. Verify properties in Reading and Live Preview, including a task at the very end of a note without a trailing newline; toggle **Show scheduled date link** off and confirm date links disappear globally. Verify untouched source, dark/light themes and RTL.
   Confirm IDs stay hidden on the active Live Preview line but remain visible in source mode. Edit the title and Description inline, confirm Save stays above the field with the mobile keyboard open, and verify a legacy `## Information` note reads as Description and migrates when saved. Convert ordinary unchecked todos from the command palette and confirm linked, completed, in-progress and empty items are untouched. Scroll/edit the sidebar without losing the task, cancel a **Delete task** confirmation, then confirm one on a disposable task and check the canonical note reaches trash and linked occurrences disappear.
7. On real iOS/Android, verify BRAT installation, narrow sidebar, scrolling, picker keyboard ownership, touch controls, background/restart timer persistence and unload cleanup.

Real-device interaction cannot be certified by desktop emulation. Stable promotion requires the owner's real-device pass and explicit approval. The first beta is for an isolated test vault, not an assertion of stable/device certification.

## First-beta verification (2026-10-31)

- 112 behavioral/policy tests; all 13 shipped TypeScript files at 100% statements, branches, functions and lines. No coverage exclusions beyond tests/declarations.
- Typecheck/build, review-parity lint (zero warnings), CSS lint, production dead-code/dependency checks, identity/privacy check and strict release guard passed locally.
- Type-blind cloud-review reproduction: zero errors; unresolved-host-type warnings are reported separately, not suppressed in real typed lint.
- Real Chromium and WebKit: Calendar/Task/Projects at 240, 320, 390 and 768 pixels, light/dark and LTR/RTL; overflow canary detected. Internal screenshots inspected. These use actual plugin components with a host shim, not the Obsidian application.
- The desktop CLI could not connect to a running Obsidian instance. No personal vault was opened or modified; live desktop and real iOS/Android acceptance are still manual beta checks.

## Second-beta verification (2026-10-31)

- 115 behavioral/policy tests; all 13 shipped TypeScript files retain 100% statements, branches, functions and lines.
- Chromium and WebKit cover the actual Calendar/Task/Projects components, modern/legacy settings and real CodeMirror Live Preview/source at 240, 320, 390 and 768 pixels, light/dark and LTR/RTL. Host stress styles reproduce oversized mobile buttons and truncated labels; checks enforce compact calendar cells, contextual cards, readable labels and hidden-preview/visible-source IDs. Overflow canary detected; screenshots inspected.
- Sidebar tests retain selection without an active editor, edit favorite/title controls, avoid repeated module scrolling and preserve external editor focus.
- Build, typed lint, CSS lint and dead-code checks passed. Type-blind cloud parity reports zero errors; unresolved-host-type warnings remain visible rather than suppressed.
- These checks use a host shim, not a live Obsidian instance. No personal vault was modified; real-device acceptance is still required before stable promotion.

## Third-beta verification (2026-10-31)

- 118 behavioral/policy tests; all 13 shipped TypeScript files retain 100% statements, branches, functions and lines.
- Projects checks cover Projects/Canceled sections and a separate Favorites tab (star icon), counts, labeled filtering and empty states. Task checks cover the hero, status dots, favorite/date/project metadata and the confirmed delete action, including occurrence removal, host trash and selection cleanup.
- The information modal joins the Chromium/WebKit matrix at 240, 320, 390 and 768 pixels in light/dark and LTR/RTL. Checks enforce shared modal chrome, title integrity, an unclipped editor and no host-width overflow; the overflow canary now uses a sized host so a zero-height scene cannot mask it.
- Build, typed lint, CSS lint, dead-code checks and cloud lint parity passed. These remain shim-based checks, not live Obsidian or real-device certification.

## Fourth-beta verification (2026-11-01)

- 121 behavioral/policy tests; all 13 shipped TypeScript files at 100% statements, branches, functions and lines.
- Inline editing replaces the text popup for titles and task note sections. Tests cover Save/Cancel for both, actions rendered above the field, Description-first card order, legacy `## Information` migration, and the section helpers for read/write/loose content.
- Todo conversion tests cover confirmation, cancellation, single/plural summaries, CRLF and indentation preservation, the no-todo notice, and refusal to convert a task note. The new command is registered as `convert-todos` and delegates through the serial queue.
- The ScheduleModal scene also fails when the dialog or its content can scroll sideways at any width (it must only scroll up and down). Real-device check still needed: with the keyboard open, the project picker list scrolls to its last row.
- The Chromium/WebKit matrix now includes the InlineEditor and ScheduleModal scenes. Checks assert the first card is Description with Sources below it, Save sits above the inline field without host overflow, and the shared modal host is top-aligned with visible actions.
- Build, typed lint, CSS lint, dead-code checks and cloud lint parity passed. These remain shim-based checks, not live Obsidian or real-device certification.

## Fifth-beta candidate verification (2026-11-01)

- 125 behavioral/policy tests; all shipped TypeScript files at 100% statements, branches, functions and lines.
- Chromium/WebKit include an EOF Live Preview scene and assert properties render for a final task line without a trailing newline. Task-title link activation, the keep-as-todo escape, the scheduled-date setting and structured Undo notice are covered by DOM tests.
- Build, review-parity lint, CSS lint, dead-code and both browser layout gates passed. UI checks use a host shim, not live Obsidian or a physical device; acceptance remains a manual beta check.

## Inspector/layout follow-up

- Verify wikilinks and Markdown links open from the inspector's task title and note sections; ordinary links in task-list cards remain separate from card activation.
- Verify the task inspector uses a single grouped details surface and that mobile Settings controls stay close to their labels at 240–390 px.
- Confirm an unfinished `[r]` recurring occurrence is not copied by automatic daily-note reconciliation.

## Edit checkbox marker command (manual)

In Live Preview and source mode on desktop, bind a key to **Edit checkbox marker** (Settings → Hotkeys). On a todo line, press it: the caret lands on the marker with the character selected (in Live Preview check that the checkbox turns into its `[ ]` source so the selection is visible). Type `x`: the todo completes as if typed. On a plain line it only shows a notice. Check the key on Windows, Linux and macOS; Option+letter can type a special character on macOS layouts.

## Last day of a repeat (manual)
- Repeat dialog → *Last day*: leave it empty (repeats for good), pick a day: the panel pill reads "Every day · until <day>", daily notes made up to that day get the todo and later ones do not, and copies already in later notes (untouched) go. A day in the past, or one the rule never reaches, is named in the dialog and nothing is saved. *Stop repeating* drops the day.
- With the last day yesterday (edit `recurrence_end`): open today's daily note; a notice says the repeat ended, the panel shows an ordinary task, and Undo brings the repeat back.

## Left-behind tasks (manual, for testers)
- Command *Carry left-behind tasks to today* (main device): unfinished tasks whose latest todo sits in an earlier daily note and that are not in today's or a later note come to today, with one Undo. Recurring, done, canceled, blocked and converted tasks and tasks scheduled for a later day are left alone. A ticked, canceled or blocked todo whose task is still open, and a todo whose task note is missing, are named in the notice instead of moved. Meant for checking that the automatic carry-forward missed nothing; it is not documented for users.

## Blocked status (manual)
- Run **Convert this task back to a regular todo** on a task shown in two notes: after confirming, both lines keep their text and marker without a hidden id, the task note is in the trash, and the panel no longer lists it. Cancel changes nothing. On a plain todo it only shows a notice.
- On a plain todo type `[/]`, `[<]`, `[!]`, `[x]`, `[-]` and back to `[ ]`, both over the old marker and after erasing it: it stays a plain todo (no task note, no picker, no dialog).
- Type `[B]` on a linked todo: the dialog opens with the task's remembered choice or the settings' defaults; Escape puts the old marker back. A recurring task shows a notice instead.
- With a due date of today (edit `blocked_next`), open or create a daily note: reminder mode writes `[B]` and keeps the task blocked; open mode writes `[ ]` and clears the block.
- Hourglass icon and orange colour in the panel (status select, list card, hero) in light and dark themes, on phone width too.

## Long-press marker menu (mobile, manual)

Automated tests cover the logic with synthetic touch events; only a device shows the real behaviour. On iOS and Android (BRAT beta), in a daily note in Live Preview:
- Press and hold a linked todo's checkbox for half a second: the menu opens, the current marker is missing, and no text selection or system callout appears. Release without moving: the checkbox does not also tick.
- Choose **Done**, **Schedule**, **Priority** and **Add time**: each behaves as typing that letter does, and the keyboard does not pop up uninvited.
- A quick tap still ticks the checkbox, and scrolling the note by dragging over a checkbox never opens the menu.
- Tick three linked todos as fast as you can: all three are done in the side panel. Tap the checkbox of a todo that is in progress `[/]`: it becomes `[ ]` and the task is open in the panel; with its timer running, the timer stops and a notice says so. With the same note open in two panes on desktop, tick in one: nothing happens twice.
- Select a linked todo in Live Preview from its checkbox to the end of its title (handles on iPhone, a drag on desktop), copy it, paste it under another heading and delete the original: it is still the same task in the side panel. Cut and paste does the same in one step. Selecting a word of the title and copying it copies only that word.
- Copy a linked todo and paste it in the same note without deleting the original: a notice names the task. Tick either copy: it is unticked again and a notice names the note and asks to delete one copy; the task is unchanged in the side panel. Delete one copy and tick again: the task is done.
- A plain (unlinked) todo offers only Open, Done, In progress and Cancel; each only changes the character.
- The rows have icons and the current marker is ticked; choosing it does nothing. Android vibrates briefly when the menu opens.
- Repeat in Reading view: **Done** on a linked todo completes the task, **Schedule** opens the date dialog; a plain todo only offers Open, Done, In progress and Cancel.
- Choose **Add subtask** on a linked todo in Live Preview: an empty indented todo appears under it (below its existing subtasks), the task picker opens for it, and the parent keeps its status. A plain todo does not offer it. Reading view does not list it. Typing `+` in a checkbox on desktop does the same.
- Settings → Organized → Task behavior → *Long-press marker menu* off: no menu in either view.
- A note outside the daily-note folder, and desktop, show no menu.

## Obsidian 1.16 on phones (manual)

Native interface changes documents, menus and notices, and the host shim cannot show that. On iOS and Android with Obsidian 1.16.2 or newer, once with Settings → Interface → *Native interface* on and once with it off:
1. Press and hold a checkbox: every marker can be reached, the current one is ticked, a tap outside the menu does not tick the todo, and the checkbox works right after.
2. Choose **Projects**, tick one and tap outside: the project is linked and the checkbox is as it was. Repeat without ticking: only the checkbox is put back. Close **Priority**, **Add time** and **Convert to note** with a tap outside: the checkbox is as it was.
3. With the keyboard up in a note, open the Organized side panel: the keyboard goes away.
4. From the side panel, open the project picker and search: the last project and **Save links** can be reached.
5. Press **Undo** in a notice. Get a notice while the side panel is open: with Native interface on, all of it is visible above the panel and the note. Then choose a command with nothing to do (*Convert unchecked todos to tasks* in a note without todos): the notice has a title and a line below it, without a button or an empty gap.
6. Open the settings of Organized and change the daily-note source: title, layout and swiping back still work.
7. Scroll the side panel to its end: the last row clears the navigation bar.
8. Under Settings → Interface, add **Open inspector** and **Schedule task…** to the navigation bar and the editor toolbar: each shows its own icon, and the panel's is a ticked list, not a calendar.
9. Open **Repair tasks and notes…**, the task picker (type `- [ ] `) and Priority: each list fills the width of the screen like the command palette.
8. Copy a picture, edit a Description in the side panel and paste: the picture lands in the attachment folder and shows in the description. Check that the system offers **Paste** at all for a picture there; also check desktop.

## Mobile toolbar picker regression

- With a mobile-toolbar-like CM transaction that inserts exactly `- [ ] ` without `Transaction.userEvent`, verify the picker opens once.
- Verify paste/drop/undo/redo and multi-line task blocks still do not auto-open the picker; choosing **Keep as regular todo** leaves the checkbox unlinked.

## Current-note task browsing

- Put the cursor on prose in a note containing linked and regular checkbox tasks, then open the Task tab; verify it lists every task line from that note.
- Tap/activate a linked task and confirm the editor focuses the matching line while the Task tab shows its details. Regular todos should move the cursor and offer **Attach/create task**; orphaned IDs should offer repair.
- Open the inspector with no recent Markdown editor and verify the Task tab gives a helpful empty-state message.

## Project notes and retired-task details
- Link a project with `[j]`: the picker lists only notes with `organized_type: project`; a new note is created in `<task folder>/Projects/` with that property. After updating, existing project notes get the property once (a notice reports how many), keeping their other properties.
- Set retention to a few days, choose *Add everything*, track time on a task, complete it and open today's daily note after expiry: the latest daily note shows the description as a quote and `- Worked …` lines under a plain checkbox, and the Day/Week views still show the block.
- Change a task's priority in the side panel with *Current task list* sorting: the list in the note reorders.

## Project sections and start date
- Link a task to a new project: the note has Open / In progress / Ongoing / Done headings and the task sits under Open. Turn recurrence on for it: the line moves under Ongoing and stays there when completed; turn it off and it returns to Open. Start the timer, complete it, cancel another: each line moves under the matching heading (Canceled appears when needed). A project note without headings gets them added when a linked task changes status. After updating, every existing project note has `organized_start` set to the update date (once); notes that already had a start keep it.

## Standalone notes
- Type `[n]` in a linked todo (or press **Make standalone note** on the Task tab): pick a folder, tags and a template, and see the path preview. With a note of the same name already there, choose between a numbered new note and linking the existing one; the existing note is never changed. The note holds the description (sub-headings included), then Sources and Notes; the todo becomes one link, other copies disappear and the task note is in the trash.

## Hide done in Projects
- Projects tab: done and canceled tasks are hidden by default and a line counts them; the eye button beside the title shows them (and the Canceled section) and the choice survives a restart. With more than 50 tasks in a list, the rest sits behind **Show all N**.

## Planning against project budgets
- Give a project a weekly budget (Projects tab, choose the project, *Set budget*) and a task in it. Open its Schedule dialog and add a time: a line under the days reads *Project · this week: … left of …* and follows each change; tap the Day grid to plan a block for it: the dialog shows the same lines under the length. Pick the project in the Projects tab filter: its bars and *Open project note* show under the filter.
- In a project note, write a todo and attach a new task: it is linked to that project. Schedule it from there with `[<]`: the daily note gets no *Open* heading and the project's todo keeps its marker.
- Schedule a task for a day next week with no daily note yet: the Week view row counts it and the Month view marks the day.

## Manual time
- Day view → **+** beside Time: pick a task, set a start/end and save; a block appears and the Task tab's tracked total grows. Tap the block: change the end and save, then Delete; the total follows. Try an end before the start, 30 seconds, more than 24 hours and a future end: each shows a reason and saves nothing. A running timer's block opens the task instead of the form. The Task tab's Timer card has a folded **Sessions (N)** list: open it to see every session newest first, grouped by day with totals; tapping one edits it.

## Project colours
- On a copy of a vault: double some todos in a project note, delete another project note, then run **Repair tasks and notes…** → *Rebuild project notes from their tasks*. Each linked task is listed once under its status, text of your own is still there, the deleted note is back, `note-backups/project-notes-*.json` holds the old text, Undo restores it, and a second run says every note already matches.
- Projects tab: with *All projects* no settings show. Choose a project and pick its colour; its note gets `organized_color: "#rrggbb"`. A dot in it precedes the project's name on task cards, and its tasks' blocks in the Day and Week views are filled with it (gray without a coloured project). Task cards themselves are coloured by status (done and in progress green). Clear removes the property.

## Hide done tasks
- Task tab with no task selected: the eye button beside the note title hides done tasks (headings with only done tasks disappear, counts follow) and a line reports how many are hidden; the eye-off state shows them again and the choice survives a restart.

## Completed-task retention

- Verify **Keep completed tasks (days)** defaults to `0`; blank, negative, fractional and over-limit values are rejected, and `0` disables cleanup.
- Complete/cancel a non-recurring task and set a short retention period. Confirm it remains linked before expiry; opening a non-today note must not trigger cleanup.
- After expiry, open today's daily note. Confirm linked occurrences across notes lose only Organized markers, keep their checkbox state/indentation, and the canonical Markdown task note moves to Obsidian's trash.
- Confirm open/in-progress, recurring, and legacy completed/canceled records without a `closed_at` timestamp remain. Simulate a concurrently changed reference and verify the task note is preserved; retry after resolving the conflict.
- Test with Obsidian's trash enabled and disabled as relevant to the vault, and verify behavior on desktop and mobile before stable promotion.
- Type `[a]`, `[j]`, `[r]` and confirm they act; type `[d]`, `[p]`, `[i]`, `[b]`, `[f]` and confirm only an icon appears.
- Tick a recurring task in today's note; confirm the Task and Projects tabs show **done · today** and tomorrow's occurrence is open.
- Type in a description, wait about a second, switch tabs and return; the text is saved without pressing a button.
- Set **Daily-note template**, schedule a task to a date with no note, and confirm the new note has the template content with the task under its heading.
- Delete the only task of a project and confirm the project is still listed.
- In the Task tab with the cursor off any task, confirm headings appear, collapse/expand on click, and stay collapsed after reopening the inspector or restarting Obsidian.
- Forward several tasks from one heading into a new daily note and confirm there are no blank lines between them.
- Select a task from the editor, press the list button in the Task tab header, and confirm the cursor moves to its heading and the note overview appears.
- With project notes linked from outside the task folder, update and restart; confirm they move into `Tasks/Projects/`, links in other notes still work, the notice lists any skipped name conflicts, and Undo moves them back.
- Link a task to a new project with `[j]` and confirm the note is created in `Tasks/Projects/`.
- Confirm task cards show a green wash when done, accent when in progress, neutral when open, in light and dark themes.
- On Android with the system font set to large, confirm the side panel does not slide sideways, the Calendar/Task/Projects tabs are readable, and dialogs fit the screen.
- Start a task timer (set In Progress), wait over a minute, stop it, and confirm a block appears in the Calendar tab's Day and Week views; a running timer shows a block ending now.
- Open Day for a date without a daily note and confirm browsing creates nothing and **Create daily note** works; tap a block or task to open it and use **Back to calendar**.
- Check Week and Day at phone width, in dark mode and with a large system font.
- In the Day view, collapse the **Tasks** heading, switch days and restart Obsidian; confirm it stays collapsed until expanded.
- Edit the text of a linked todo in a daily note, pause for a second, and confirm the Task tab, the task note's title and the same todo in other notes show the new text.

## README screenshots

The images in `resources/screenshots/` are rendered, not captured: `scripts/render-screenshots.mjs` bundles the real inspector view and `styles.css`, loads fixture data from `scripts/screenshots/entry.ts` in headless Chromium at 2x, and writes `<scene>-light.png` and `<scene>-dark.png`. The clock is fixed to Wed 4 March 2026, 15:20, so the output does not drift. Obsidian's own chrome is approximated (default theme variables, Lucide icons from `scripts/screenshots/icons.json`, ISC licence); the content is the plugin's.

- The same script also writes the crops the What's new note embeds (`SHOTS` in the script, output in `src/whatsNew/shots/`); commit them with the change that alters the panel.
- `npm run screenshots` rewrites the images (`npm run screenshots -- day week` for some scenes). Open every changed PNG and look at it; the check below cannot see wrong content.
- `npm run check:screenshots` renders into a temp folder and fails on a script error, horizontal overflow, an empty scene or an icon without a glyph. CI runs it in the Chromium job.
- A new icon in the UI makes the check fail with its name; add its Lucide paths to `icons.json`.
- A new scene is one entry in `SCENES` (script) and one branch in `entry.ts`; add it to the README with alt text.
- The `*-annotated` scenes redraw a base scene on the light theme with numbered, dashed boxes (`task-annotated`, `month-annotated`...). Each callout is a CSS selector, measured with `getBoundingClientRect()`; a selector that stops matching throws, and `scripts/lib/calloutChecks.mjs` (tested in `src/tests/calloutChecks.test.ts`) fails the run when numbers skip, a box or circle leaves the image, or circles overlap. They are written as `<scene>.png`. The README legends are bullet lists with the number typed out (GitHub renumbers `1.` lists), in the same order; change both together.

## Onboarding card

- The card's content is `src/onboarding.ts`; its figures are `src/onboardingFigures.ts` (real panel classes, no images); the modal is `OnboardingModal` in `src/modals.ts`.
- Automated: step stepping, keys, once-only `done`, startup rules (only after layout-ready, only at a real start, not while writes are paused) and that every class a figure uses exists in `styles.css`; Chromium and WebKit layout scenes `Onboarding1`..`Onboarding15` and `WhatsNew` at 240-768 px, light/dark, LTR/RTL and 1.3x text.
- Review the steps as pictures with `node scripts/render-screenshots.mjs --all --out <folder>` (the onboarding steps are not part of the README set) and look at them in light and dark.
- The first-run rules (who gets the tour, who gets What's new) are in [onboarding-and-whats-new.md](./onboarding-and-whats-new.md) with their tests in `src/tests/whatsNewFlow.dom.test.ts`.
- Manual (not covered by the host shim): delete the plugin's `data.json`, reload the plugin (or restart Obsidian), confirm the card appears once about a second after the workspace is ready (and no What's new), also when you enable the plugin in a running Obsidian, dismiss it with Skip, Esc and Get started, confirm it does not return, then run **Show onboarding card** and the Settings button. Check phone width and a large system font.
- The reverse commands (`unlinkTasks` in `src/service.ts`) are covered for one note and the vault, CRLF, unlinked and plain notes, task notes being skipped, a stale note aborting, and Undo. Manual: convert a real daily note and back, confirm no `<!--organized:` comments remain and that Undo restores them.
- The layout check also shrinks the viewport to 600 px tall for every onboarding step and fails if the card leaves the screen, hides a button or stacks the buttons; `node scripts/render-screenshots.mjs --phone --out <folder> onboarding-8` shows a step on a 390 x 640 phone with the hostile mobile button style.

## Task note migration (manual)

On a **copy** of a vault with task notes from an older beta: install the beta, restart Obsidian, and confirm the notice "Task notes updated" appears once. Open several task notes as plain Markdown (description text first, `## Sources` last, no `## Description` or `## Notes`), and in the Task tab (Description and Sources cards, `[[links]]` clickable when not editing). Check `.obsidian/plugins/organized/note-backups/` holds the old text, press Undo and confirm the old text returns, restart twice and confirm nothing is written again.

## Retire window (manual)

On a **copy** of a vault with task notes named after ids (made by an older beta): install the beta, restart Obsidian, and confirm the notice "Task notes renamed" appears once, that `Tasks/` now reads like a list of todo titles (counters for duplicates, no clash with any other note in the vault), that todos, the Day/Week views, the side panel and `[[links]]` still work, that a backup `note-backups/task-names-*.json` exists, that **Undo** restores the id names, and that a second restart changes nothing. Then rename one task note by hand and confirm its todo and panel still open it; copy a task note and confirm the message names both notes. With two synced devices, update both before the first restart: an older version looks for `Tasks/<id>.md`.

On a **copy** of a vault: open **Retire tasks…** and try each combination (links + rename, plain + keep, strip properties with a user-added `tags` property, trash). Check: the status line matches what happens; file names read as the todo titles (duplicates numbered); links in daily and project notes open the renamed notes in your link style (wikilink and Markdown); a stripped note keeps only your own properties and the text; a running timer was logged; `note-backups/retire-*.json` holds the old text; **Undo** restores text and names; a trash run offers no Undo and the notes are in Obsidian's trash; the vault opened with the plugin disabled reads naturally. Try a phone width and a large system font.

## Subtasks (manual check on a copied vault)

1. In a daily note, write `- [ ] Parent`, press Enter, Tab, type a title and choose **Create new task**: the parent's task note gets `subtasks: ["[[…]]"]` about a second after you stop typing, and no note text changes.
2. Shift-Tab the subtask: the list empties. Tab it again, then select both lines and Shift-Tab/Tab as a block: the lists follow, once.
3. Move a subtask under a different parent (cut and paste): it leaves the first list and joins the second.
4. Delete a subtask line, then undo (Ctrl/Cmd-Z): the link goes and comes back.
5. Enable **Subtask progress**: `0/2` gray, `1/2` accent, `2/2` green; right alignment keeps the symbol left of the fixed ones.
6. Rename a subtask's title in the panel: the parent's list shows the new link.
7. Run **Add subtask** on a parent that already has nested notes: the new line lands after them and the picker opens.
8. Edit a note with Organized disabled (indent a linked todo), re-enable, run **Repair tasks and notes…** → *Repair subtask links in this note*. With no note open, the list offers only the three repairs for the whole vault.
9. Complete a parent that has an open, a running (timer) and a done subtask: the open and running ones complete, the timer stops, the done one is untouched; the notice names them; **Undo** reopens them and restarts nothing else. Cancel a parent: open subtasks cancel, done ones stay done.
10. Complete the last open subtask by hand: the parent stays open, `n/n` turns green, and the Task tab shows **Complete parent**.
11. Forward a parent that has an open, a running and a done subtask (put your cursor on it and type `[>]`, or open today's note after a day): tomorrow's note shows the parent with the open and running subtasks indented under it, the done one stays in the old note, the old lines show the forwarded marker, and the notice has **Undo**.
12. Forward one subtask on its own: it lands under its parent if tomorrow's note has the parent, otherwise at the end of the section, and its place in the parent's `subtasks` list does not change.
13. In the Task tab of a task, press **Link existing task…** and choose another open task: it appears as a subtask (the parent's `subtasks` list gains its link) and no todo line moves. On a loose task choose **Add details… → Subtasks → Make subtask of…**; on a subtask press **Remove from parent**. On a phone-sized panel the subtask rows must look like plain rows, not filled pills.
14. Link a task that sits at the top of the list in a daily note with **Link existing task…** (parent in the same note): its line moves under the parent, indented, with everything that was under it; the notice's **Undo** puts it back.
15. On a copy of a vault written by beta 72 to 75 with panel-made relations: after updating, those todos are indented once, `note-backups/subtask-indent-*.json` holds the old text, Undo restores it, and a second restart changes nothing. **Repair tasks and notes…** → *Indent subtasks under their parents* reports that everything is in order.
16. Press **Add subtask** (or link a task from the panel): the new line is indented exactly like one made with Tab, shows the nested list's guide line in Live Preview, and Shift-Tab undoes it. With *Use tabs* off in Obsidian's Editor settings the line uses the spaces of the *Indent* setting. Subtasks written by beta 76 or earlier with two spaces are re-indented once after updating.

## Bug hunt before every stable release

A passing suite at 100 % coverage only covers what the harness models. Before promoting a beta to stable, run the `bug-hunt` skill (`.claude/skills/bug-hunt/SKILL.md`; method and classes in the playbook's `BUG-HUNT.md`) on the diff since the last stable tag. It lists the gaps the harness hides: ordering and races, stale caches, lifecycle gaps for new metadata, host and platform differences, focus, overflow, batch failures, date boundaries and hidden views.

Every bug it finds, and every bug a tester reports, is fixed together with a regression test that failed on the old code (revert the fix once to prove it), kept in the permanent suite, and covering the neighbouring states, not only the input that bit. `feature-done` and `release-stable` check for this.
