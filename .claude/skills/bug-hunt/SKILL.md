---
name: bug-hunt
description: Systematic bug hunt for an Obsidian plugin diff or release line. Use before promoting a beta to stable, after a feature lands, or when asked to "find bugs", "audit", "look for races" or "review since last stable". Covers race conditions, event ordering, stale caches, new-metadata lifecycle gaps, mobile/host differences, keyboard focus, layout overflow, batch poisoning and date boundaries, each with a grep recipe and a test pattern.
---

# Bug hunt

Built from the bugs the 0.1.4 betas of this plugin shipped and then fixed, plus the incident table of the playbook (`obsidian-plugin-playbook/INCIDENTS.md`, cloned next to this repo; read it first, every row is a class that already bit once). Passing tests did not catch them: each lived in a gap the harness does not model. Hunt those gaps on purpose.

## Scope first
`L=$(git tag --sort=-creatordate | grep -v beta | head -1); git diff --stat $L..HEAD -- src ':!src/tests'`. Read changed files top-down by churn. For every changed function ask the classes below; write a failing scratch test before claiming a bug (a claim without a repro is a guess).

### Full sweep (no diff to read, or the diff is the whole product)
A release line that was hunted by diff still hides bugs in code no diff touched. Sweep by module instead of by churn: (1) persistence and parsing (`repository`, `codec`, `model`, settings loading), because a wrong write there loses data; (2) host event handlers (`main`); (3) the service pipelines; (4) views last. For text codecs do not read, generate: run the randomized edit run in class 18 first, it found two bugs in code four hunts had read. Then run the whole suite under a time zone matrix (class 26).

## The classes (and where each bit us)

1. **Async ordering / races** (new daily note filled before the template settled; sync delivering a note two devices both filled; write queue taken too early).
   - Grep: `await` between a read and a write of the same file; `vault.create` / `modify` / `process` followed by logic that assumes the result is visible; `setTimeout`/debounce; any "exists then create" pair.
   - Ask: what if the other device, a second event, or the Obsidian template plugin writes between these two lines? Is the read-modify-write inside one `vault.process` / the write queue?
   - Test: fake timers plus a promise you resolve late; fire the second event before the first awaits finish; run the same operation twice concurrently and assert idempotence (no duplicate lines, no lost edit).

2. **Event ordering and host lifecycle** (mobile: opening a note closes the drawer; `layout-change` vs `active-leaf-change`; pending state that never clears).
   - Grep: `workspace.on(`, `registerEvent`, fields named `pending*`, `current*`, `last*`.
   - Ask: who sets it, who clears it, what if the clearing event never fires, fires twice, or fires before the view exists? Does an unrelated path (user opens another note by hand) cancel it? Is the handler a no-op when the view is closed?
   - Test: drive events in the wrong order, twice, and not at all; assert state ends clean.

3. **Stale derived state and caches** (retired-work cache keyed by mtime; calendar showing yesterday while today's note is open).
   - Grep: `Map`/object caches, `cache`, memo keys, fields copied from settings or a note at construction time.
   - Ask: what invalidates it? Does the key change on every real change (mtime and size can both stay equal; mocks keep stat constant, so tests hide this)? Does a rename/move/delete/sync-in update it?
   - Test: change the source without changing the key; change it from another code path (rename, undo, sync).

4. **New metadata lifecycle gaps** (recurring/budget/plan fields not handled on retire, forward, convert, rename, copy, undo). Every new frontmatter key or line format is a column in a matrix of pipelines.
   - Found on 0.1.5: making a task recurring forced `status: open` but left `auto_started_block` and the `[/]` todo a planned block had written; nothing ever put the line back. Ask, for every action that sets a status by spreading a new object (not `setStatus` + `syncLines`): which markers and claims did the old status leave behind?
   - Found on 0.2.0 (the blocked status, a new status value): every list of statuses is a column. `reconcile`'s second pass (a scheduled day with no note) listed only completed and canceled, so a blocked task came back to today; forward and Schedule wrote `[ ]` for a task that stayed blocked. Grep `"completed", "canceled"` and `=== "open"` and decide for each whether the new status belongs; test every pipeline that writes a marker with the new status. A check that finds nothing must also write nothing (a command made today's note up front).
   - Found on 0.2.0 (second hunt): a two-step change must do the step that can fail first. Resurfacing a blocked task in open mode opened the task and then wrote its todo; when the write failed the task was open, had no todo anywhere and was never seen again. Write the todo first, then change the status, and test each step failing.
   - Build the matrix: rows = each new key/line (`recurring`, `recurrence_periods`, `recurrence_times`, `recurrence_skips`, `scheduled_dates` (several days; `scheduled` derived), `time_budget_seconds`, `planned_sessions`, project links, worked lines); columns = create, edit, complete, cancel, forward to next day, retire/strip/trash, convert note, project rename, Undo, sync conflict copy, parser round-trip (`codec`).
   - Grep: the key name across `src/`; any pipeline that does not mention it either handles it implicitly (derived from `newTask`/`ORGANIZED_KEYS`, fine) or forgot it.
   - Test: property round-trip (write then parse equals input), and an end-to-end "task with every field set goes through the lifecycle and nothing is lost or resurrected".

5. **Host and platform differences** (button `white-space: nowrap` from host CSS; phone keyboard covering lists; long-press release ticking the checkbox; mobile vs desktop branches).
   - Grep: `Platform.is`, `isMobile`, `touch`, `pointer`, `mousedown`/`click` on the same element, `blur`/`focus` handlers.
   - Ask: what does the host stylesheet apply to this element? Which event fires after the one I handle (release after long press, click after touchend)? Is the desktop-only or mobile-only branch covered by a test that sets the platform both ways?

6. **Keyboard and focus** (Tab could not reach Save links).
   - Ask: can every control be reached and left with Tab, Shift+Tab, arrows, Enter, Escape? Does a handler `preventDefault` without moving focus? Does the first focus land somewhere sensible, and does the modal return focus when it closes?
   - Test: dispatch real `KeyboardEvent`s from the focused element and assert `document.activeElement` after each.

7. **Layout overflow** (long titles over icons, properties stranded, dialog wider than a phone).
   - Ask: what is the longest realistic text (one unbroken 60-char word, 200-char title, RTL, emoji)? Does a flex child have `min-width: 0` and `white-space: normal`?
   - Test: `npm run check:layout` with a long-content fixture in both engines; measure with Range rects, not offsetWidth alone.

8. **Batch poisoning and partial failure** (one unwritable task note kept every recurring task out of a new daily note).
   - Grep: `for ... of` / `Promise.all` / `map(async` that writes or throws per item.
   - Ask: if item 3 of 10 throws, do 4..10 still happen, is the user told which failed, and is state left consistent (no half-applied change without an Undo record)?
   - Test: make one item fail (permission, parse error, conflict copy) and assert the rest succeed and a notice names the failure.

9. **Date and time boundaries** (midnight carry-forward, invalid `day(0)`, DST, week start, timezone, planned block crossing midnight).
   - Grep: `new Date(`, `Date.now`, `moment(`, `localDate`, `getDay`, `86400`, `* 24 * 60 * 60`.
   - Ask: what runs at 23:59:59 vs 00:00:01? What if the clock jumps (sleep/wake) or the device timezone differs from the sync partner? Is `86400` ever used as "one day" across a DST change?
   - Test: fake timers at boundary instants; DST dates; month ends; Feb 29; Monday/Sunday week start.
   - Times stored as clock times (`recurrence_times`) become instants per day and per device zone: make them with local `Date` fields, never `+ 86400000`; test the days the clocks change under `process.env.TZ = "Europe/Prague"` (Node honours it at runtime). Derived data that hides the past (repeating blocks only from today on) must not hide it from rules that look back (a run noticed after midnight).

10. **Data safety on load/save** (writes as a side effect, hand-edited or foreign data, sync conflict copies).
    - Ask: is anything written without a user action? Does a parser throw on a half-written, reordered, or foreign-plugin note? Does a merge stay commutative and idempotent?

11. **Doc and asset drift** (onboarding and What's new out of date, screenshots stale).
    - Check: `releaseNotes.ts`, `onboarding.ts`, README, CHANGELOG, screenshots all mention each user-visible change since the last stable; `render-screenshots --check` passes.

12. **Test blind spots** (the meta class; see also the playbook TESTING.md: WebKit layout, property tests, upgrade fixtures). A green suite only means the modelled world works.
    - List what the harness fakes (constant `stat`, immediate events, no host CSS, no sync, one device, no real clock) and ask which claimed behaviour depends on exactly that. Say so in the report; do not call it verified.

13. **Swapped source of truth and fire-once automation** (found by running this skill on 0.1.4).
    - A helper changed from reading field A to field B (`time_tracking_started_at` -> `status === "in_progress"`). Find every caller and every state where A and B diverge (recurring tasks keep `status: "open"` while a timer runs, so the marker became " " for a running timer).
    - An automatic action keyed on current state alone (`dueStarts`: open + block covers now) re-fires after the person undoes it, because undoing clears the memory that it already fired. Ask: what remembers "already done for this trigger"? Test: fire, let the person revert, tick again, assert it stays reverted.
    - An automation that runs only on a timer leaves the state it should react to visibly stale until the next tick (a planned block added while already under way left the task open for up to a minute, which reads as "it does not work"). Ask: which of the person's own actions change the automation's input (`addPlanned`, `changePlanned`)? Run the check right after each, and test without advancing the clock.
    - A handler that reacts to a host event (`create`) cannot see the caller's intent (a command that creates the note itself on a secondary device got "did not add recurring tasks" while adding them). Ask which of our own code paths also raise this event, and whether the handler's message is true for them.
    - An automation that measures from the trigger's own time (a timer started at the planned block's start) is right when it notices late, and wrong when the person made the trigger just now (a block saved at 13:00 that began at 08:00 credited five hours never worked; a block cut short under a running timer took back time already tracked). Ask: does the code tell the person's edit apart from the clock tick? Test both with the same data: the tick at 13:00, and the edit at 13:00.
    - An Undo record taken before the automation reacts to the same action (a timer started at once by the plan that was just saved) is stale: Undo then finds the note changed and refuses. Record the follow-up write in the same change list, and test Undo right after an action that triggers it.
    - An action that replaces data in two steps (remove the old block, then schedule) loses it when the second step fails. Do the step that can fail first; test with that step rejecting.
    - A derived thing shown on one day but owned by another (the after-midnight part of a night block) must be edited through its owner's day; test a tap on each part.
    - A draft saved as a diff (the Schedule dialog: moved, added, removed days and their blocks) must take the stored state as it is at save time, write what can fail first, and never touch what it does not own (blocks that have begun, days of other devices). Test each diff step with the write failing, and a save right after the minute check changed the task.
    - Text the plugin writes into a line for show (planned times after the title) changes the line under any context a dialog holds: resolve must accept a line that differs only there, and a parser that splits such text off must not take it from a title that really ends that way. Test a title that looks like the shown text, and a dialog acting after a sync.
    - Every pipeline that moves a task to another day (schedule, reschedule, forward by hand with `>`, the automatic carry-over) is a column for its automation inputs: a manual forward left today's planned blocks behind, so they started the timer of the task just put off and wrote `[/]` over `[>]`. Ask, for each move, whether what drives the automation (planned blocks, claims) goes along, and test each move followed by the minute check.
    - Manual "mark as done" next to automation that already did it (Log as worked after the timer ran the block) counts twice; offer it only for what is left, and count what is left.
    - A memory of "already done" keyed on exact equality with its source (`auto_started_block === block.start`) breaks when the source is edited or recomputed (repeating times, a day changed alone, another zone). Key it on something that survives (an instant inside the stretch of planned time) and test an edit between the two ticks.
    - Late `onLayoutReady` blocks: every one needs the same `loaded`/`unloaded` guard as the first, or a plugin disabled during startup leaks timers and listeners that still write.

14. **Hidden or stale views** (panel stale after the phone drawer was closed, search box rebuilt per keystroke closing the keyboard, leaf reuse saving an empty buffer over a note).
    - Ask: what draws the view while it is hidden, and what redraws it on reveal (`layout-change`, `active-leaf-change`, `onResize`)? Does a refresh ever rebuild an element that has focus? Does navigation (open, reuse leaf, close) trigger a save?
    - Test: change data while the view is hidden, then reveal; focus an input, trigger a refresh, assert the element and caret survive.

15. **Clocks, zones and "empty" vs "failed"** (mtime gates skipped a remote version forever; UTC dates off by a day in the evening; failed sync reported as "no data"; progress marked before data was stored).
   - Same shape for "unclear" vs "gone": `parentIds` leaves out a task on two lines, and the nesting watcher read the missing entry as a deleted line, so pasting a copy of a subtask or its parent unlinked it. Test: paste a copy, delete either copy, delete the whole block; assert the parent's list after each.
    - Grep: `mtime`, `ctime`, `toISOString().slice(0, 10)`, `Date.parse` on date-only strings, `catch { return [] }`, "mark done" before the write has resolved.
    - Ask: does a skipped, failed or partial read look identical to a legitimate empty result? Is anything marked done before the data it describes is durable? Do dates shown to a person come from local fields?
    - Test: run the date suite under three `TZ` values (e.g. `UTC`, `Pacific/Auckland`, `America/Los_Angeles`) at 23:30 and 00:30 local; make the read fail and assert the UI says failed, not empty.

16. **Transient states** (a hidden task id flashed for one keystroke while a marker was retyped; a line parsed as non-task for one transaction).
    - Ask: between two user keystrokes or two awaits, is there a state in which the model, parser or decoration is wrong for a moment? Test the intermediate document, not only the final one.

17. **Shared mutable defaults and sticky state** (nested objects shared between loaded settings and `DEFAULT_SETTINGS`; one-time flags never reset).
    - Grep: spread of an object containing arrays/objects (`{ ...DEFAULT }`), module-level `let`/`Map`/`Set` that survives plugin disable/enable.
    - Test: load settings twice and mutate one; disable then re-enable the plugin in the harness and assert no old listener, timer or cache remains.

18. **Structural edits that drop or move a line** (deleting or unscheduling a parent left its subtasks indented under nothing, which Markdown reads as a code block, so the plugin lost them; sorting a CRLF note whose last line has no line break mixed endings).
    - Grep: `splice(`, `.filter((_, index)` / `.filter((_line, index)` (convert-to-note dropped the other copies' lines this way), `join("\n")` on text from a note, `split("\n")` where the code elsewhere uses `split(/\r?\n/)`.
    - Ask: what hangs off the line (children, continuation lines, blank-line separators, `\r`)? Does the result still parse to the same tasks (`parseTasks` before and after)? Can the block you move contain the anchor you move it to?
    - Line endings: edits that `split("\n")` and `join("\n")` keep a CRLF note's `\r` on each row, but removing the last row leaves a dangling `\r` with no `\n` after it, and the next insert then writes `\r\r\n` and a lone `\n`. Pick one splitter (`/\r?\n/`) and one joiner (the note's own newline) per function, and assert after every edit that stripping `\r\n` leaves no `\r` or `\n`. Test the moved or removed block being the last line, with and without a final newline.
   - Indentation is columns, not characters: a tab goes to the next multiple of four, and a child needs at least the column where its parent's text starts, so `  1. ` (indented, ordered) needs more than one tab or two spaces and `10. ` more than `1. `. Compute the child indent from the parent's marker width; test an indented ordered parent, a wide number, a space unit and a tab unit, and check the result with the real parser (`child.parent === parent.line`), not by string.
   - Randomized edit run (write it first, it is cheaper than reading): seeded generator of notes (CRLF and LF, final newline or not, tabs, spaces, bullets and ordered items, headings, prose, fences, quotes, todos with and without ids), then every codec edit at every task, asserting: nothing throws except the documented "missing or ambiguous" error, every id that parsed before still parses after, the newline style survives. Keep the oracle honest: an id that did not parse BEFORE (code block by indentation, lazy continuation) is not a loss, so compare "before is a subset of after"; and an edit that changes what the surrounding paragraph means (prose directly above odd indentation) is a Markdown quirk, not a finding. Report only classes of failure, one example each, then reduce to a hand-written regression test and delete the generator.
   - Test: a property check over random notes (CRLF and LF, tabs and spaces, headings, fences, prose between items): run every codec edit and assert the multiset of task ids and the newline style survive and nothing throws. Then a model-based run: random service operations (create, schedule, status, subtask, recurrence, rename) on a harness vault, with the invariants "no `organized:` id without a task note", "no non-recurring id twice in a note", "a scheduled task has a line on its day".

19. **Panel actions use the panel's task, not the cursor's** (the Timer card passed the editor cursor's todo, which can be another task in another note, to the status change of a recurring task).
    - Grep: `this.owner.context` in `view.ts`; every use must be guarded by `context?.line.id === id`, or go through `contextFor`.
    - Test: put the cursor context on a different task in a different note, act from the panel, assert only the panel's task changed.

20. **Links by name outlive the note** (a subtask cleaned up after it expired, retired to the trash or turned into a note stayed in its parent's `subtasks` list as `[[Name]]`; the next task with that title got the name and was adopted as the subtask).
    - Grep: `trashNote`, `converted_to`, every place a task note stops being a task (trash, strip, convert); `nameTaken` / `freePath` for who hands out names. Only `deleteTask` used to drop the parent's link.
    - Ask: who else refers to this note by name or path (parent lists, project links, `converted_to`)? When the note goes, is each reference removed, and if it cannot be (deleted by hand, sync), can a new note take the name and inherit the reference?
    - Test: remove the child through every pipeline, create a task with the same title, assert `parentOf` is null and the parent's list no longer holds the link.

21. **Input dropped instead of queued, and the host's edits that carry no user event** (a `busy` counter made `onEditorUpdate` ignore every tick while any action was running, so a todo ticked right after another one, or during the minute check, stayed open in the panel; a Live Preview click on `[/]` or `[-]` makes `[ ]` with no user event and no cursor on the line, and nothing handled it).
    - Grep: `if (this.busy`, `if (this.pickerOpen`, every early `return` in an event handler (`onEditorUpdate`, vault events, `render`) that depends on "something else is going on"; `userEvent`, `!user`.
    - Ask: is the person's action lost for good when this returns, or done later? A guard against the plugin's own writes must recognise that write (`Repository.ownText`), not a time window in which the person may act too. Which host actions change the note without a user event (checkbox click, mobile toolbar, a second pane), and for each marker, what does a click turn it into?
    - Test: start an action that does not finish (`plugin.run(() => promise)`), send the edit, then let it finish and assert the edit took effect; click every marker with no user event and the cursor elsewhere.

22. **Hidden text left out of what the person selects** (Live Preview hides each todo's `<!--organized:id-->` comment with a replace decoration; a selection made with a phone's handles or a mouse drag ends at the visible end of the title, before the comment, so a copied or cut todo was pasted as a plain todo and the task lost its line).
    - Grep: `Decoration.replace`, `atomicRanges`, `display: none` on anything that carries identity or structure; `copy`, `cut`, `drop`, `clipboard`.
    - Ask: what does a selection that looks whole on screen actually contain? Which hidden text must travel with the visible text (copy, cut, drag), and which must stay behind (a word of the title)?
    - Test: put a real DOM selection over the visible text only and fire the browser's own copy (`document.execCommand('copy')` in `scripts/check-layout.mjs`, both engines); in jsdom, dispatch `copy`/`cut` on `contentDOM` with a fake `clipboardData` and the page selection inside the editor.

23. **A stored field that is not what the person should see** (a recurring task keeps `status: open` for every day, because each day's todo holds that day's state; choosing *in progress* in the side panel started the timer and wrote `[/]`, but the status box read `task.status` and flipped back to *open*, which read as "it does not work"; the in-note status property showed *open* next to a ticked `[x]`).
   - Grep: every display of a field that has a "shown" helper (`shownStatus`, `markerOf`, `statusOfMarker`): `task.status` in `view.ts`, `render.ts` (`symbolOf`), `modals.ts` (picker labels), `data-status`, `STATUS_ICONS[`, `aria-label` built from a field.
   - Ask: is there a kind of task (recurring, converted, retired, secondary device) for which the stored value means something else? Does every place that shows it go through the same helper, and does a select or toggle written from the stored value undo the person's choice on the next render?
   - Test: for each such kind, set the state the person would set (from the panel, from a marker, from a timer), render every surface (panel select, hero icon, list badge, in-note property in Live Preview and Reading view, picker), and assert they all agree with the todo.

24. **Units and precision at the extremes** (a project budget of a few seconds stored in hours rounded to 0 and disappeared as "no budget"; a stored value that is valid in one place and ignored in another).
    - Grep: `Math.round(`, `toFixed(`, `/ 3600`, `* 3600`, `parseFloat`, `Number(` on user text, every constant `MAX_*`/`MIN_*` and where it is enforced.
    - Ask: is the stored unit coarser than what the person can enter (hours for seconds, a day for a time)? What does zero, the smallest positive value, the largest allowed value and one past it do at every layer: dialog, parser, writer, display, sum? Does a value the writer produces always survive the reader?
    - Test: round trip the smallest and largest value through write then read then display; assert a value is either kept exactly or rejected with a message, never silently turned into "none".

25. **Upgrade residue and mixed versions** (a state the previous version left behind that the new logic never cleans: tasks 0.1.4 had set in progress for a planned block stayed `[/]` for good; a new text form of a field that an older version on a second device does not read and drops the next time it saves).
    - Grep: every value the previous stable could have written that the current code treats as "cannot happen"; every format change (`plannedText`, new keys, new line shapes); settings migrations and their one-time flags.
    - Ask: what does a vault written by the last stable look like when the new version opens it, with no migration run yet and with it half run? What does the OLD version do to what the new one writes, on a second device that updates later? Does the release note tell people to update every device first?
    - Test: an upgrade fixture (a note set exactly as the last stable wrote it) opened by the new code: no write on load, repaired by the documented action, and a second run changes nothing. A round trip through the old reader's rules for the new fields, written down as an accepted loss or fixed.

26. **Tests that bake in the author's environment** (three tests passed for a year and failed only under another time zone: times built from `...Z` strings while the code works in local days, `startsWith("2026-03-06")` on an ISO string, `new Date().toISOString().slice(0, 10)` compared with a local date; the same shape exists for locale, platform and clock).
    - Grep in tests: `toISOString().slice`, `T..:..:..Z`, `startsWith('20`, `getUTC`, `Date.UTC`, `new Date("2026-` without a time, `process.platform`, hard-coded `Europe/...`.
    - Ask: does this assertion mean the same in every time zone? A test that only passes in the author's zone proves nothing about the others, and a failure under another zone is either a fragile test or a real product bug; decide which by reading the code under test, never by changing the zone until it passes.
    - Run: the WHOLE suite, not only the date tests, under `TZ=UTC`, `Pacific/Auckland` (+12/13, next day early), `America/Los_Angeles` (-8/-7, previous day late), `Europe/Prague` (DST) and `Asia/Kolkata` (half hour): `for tz in ...; do TZ=$tz npx vitest run; done`. Fix fragile tests to build instants from local fields.

27. **Two parsers for one format, and refusals without a reason** (the project rebuild matched todo lines with its own regular expression: ids in capitals, inline code in triple backticks and an unclosed fence made the two disagree, and the safety check refused the note with no reason shown).
    - Grep: `organized:(` outside `codec.ts`; `catch { failed.push(`.
    - Ask: does a second reader accept exactly what the first one does? When a safety check refuses, does the person learn which note and why, and is there a fallback that still loses nothing?
    - Test: every id form `validId` accepts, fences opened, closed and left open, and a table of odd notes that must all succeed.
28. **The focused document or the newest record taken for the right one** (`activeDocument` at load is the settings' own document; an older notice's Undo used the newest change).
    - Grep: `activeDocument`, `activeWindow`, `getActiveFile` in setup code; closures in notices and dialogs that read a field of the service when pressed.
    - Test: start with another document focused; show two notices and press the older button.

## Method
0. Pick the scope: a diff since the last stable, or the full sweep above when the line was already hunted by diff.
1. Scope the diff; list changed behaviours.
2. For each, walk every class; write the question down only if it could apply.
3. Repro with a scratch test (`src/tests/*.dom.test.ts` patterns, `harness()`); keep it only if it becomes a real regression test with 100 % coverage.
4. Rank by user damage: data loss or duplication > wrong data shown > stuck UI > cosmetics.
5. Report: file:line, trigger, effect, repro status (reproduced / reasoned only), suggested fix and the regression test that will guard it. Separate "reproduced" from "suspected".
6. Fix each reproduced bug with its regression test (see Rules); a suspected bug gets a reproducing test first or is dropped.

## Rules
- **No fix without a regression test.** Every bug this skill finds is fixed together with a test that fails on the old code and passes on the new: write the repro first, watch it fail for the right reason, fix, watch it pass, and say so in the PR ("reverted the fix, test failed: <message>"). The test lives in the permanent suite (100 % coverage rules apply), is named after the behaviour, and covers the whole class where cheap (the other states, the other pipelines), not only the one input that bit. A fix without such a test is not done; `feature-done` and `release-stable` both check for it.
- Never fix and release inside the hunt; report first unless told to fix. Fixes follow `feature-done` and `release-beta`.
- When a bug is fixed, add its class and the repro pattern here if it was not covered.
- State what you could not verify (real device, real sync, real Obsidian).
