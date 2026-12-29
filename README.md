# Organized

**Your daily note stays your daily note. Organized gives its todos a memory.**

Many of us run our day from a daily note: a few checkboxes, some notes, done. That works until a todo needs more than a checkbox: it is unfinished and should show up again tomorrow, it matters more than the rest, it belongs to a project, it needs a deadline, a few notes, or a timer. Organized adds exactly that, without moving your work out of Markdown. No service, telemetry or proprietary task database.

## See it

The side panel, rendered from the plugin's own code and styles with sample data (light or dark, following your GitHub theme).

<table><tr><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/day-dark.png"><img src="resources/screenshots/day-light.png" alt="Day view: the day's tasks above a time grid with blocks for when each task was in progress, overlapping blocks side by side, and a now-line." width="300"></picture><br><sub>Day</sub></td><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/week-dark.png"><img src="resources/screenshots/week-light.png" alt="Week view: seven day rows, each with its done and total counts and a thin timeline of when work happened." width="300"></picture><br><sub>Week</sub></td><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/month-dark.png"><img src="resources/screenshots/month-light.png" alt="Month calendar with a dot on days that have a daily note, and active, done-today and timer counts." width="300"></picture><br><sub>Month</sub></td></tr></table>

<table><tr><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/task-minimal-dark.png"><img src="resources/screenshots/task-minimal-light.png" alt="Task tab for a task with nothing added: just a title, a status and an Add details menu." width="300"></picture><br><sub>Task, nothing added</sub></td><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/task-dark.png"><img src="resources/screenshots/task-light.png" alt="Task tab: a task with its status, description, priority, schedule, running timer, projects and sources." width="300"></picture><br><sub>Task, everything added</sub></td><td align="center" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="resources/screenshots/projects-dark.png"><img src="resources/screenshots/projects-light.png" alt="Projects tab: tasks grouped by project with a filter, colour dots and counts." width="300"></picture><br><sub>Projects</sub></td></tr></table>

## Why another plugin?

There are excellent calendar plugins and excellent task plugins. Organized is neither a calendar you plan in nor a database you query. It is built around one habit: **you run your day from a daily note**, and the todos in it should not be forgotten, lost or turned into something else.

- **Most task plugins make your todo an item in their system.** Special syntax, query blocks, dashboards. Organized leaves your `- [ ]` line exactly as it is and adds a *memory* behind it: when it was scheduled, how many days it was carried over, how long you worked on it, which project it belongs to.
- **Most calendar plugins show your notes by date.** Organized shows what you did: a week of bars and a day of time blocks drawn from the timers you actually ran, coloured by project.
- **Procrastination becomes visible.** A todo you keep carrying over shows it, in a strip of small squares that turn from green to red against *your own* habits, not a fixed rule.
- **Nothing to adopt.** Open today's daily note and yesterday's open todos are already there. Everything else is opt-in, one todo at a time.

Organized is **not** a query language, a kanban board or a dashboard builder. If you live in those, a dedicated task plugin is the better home for your todos, and Organized can sit next to it. If you only wish your daily note remembered what you did not finish, this is for you.

## Why use it

- **Unfinished work follows you.** Open today's daily note and yesterday's open todos are already there. Nothing is copied by hand and nothing silently disappears.
- **A todo can grow when it needs to.** Priority, a scheduled date, a description (write `[[Note]]` in it to link any note), sources, a recurrence, projects, tracked time: each one is added only when you ask for it.
- **It is still your Markdown.** A todo is a normal `- [ ]` line in a normal note. The details live in a plain note file, so search, links, sync and backups work as they always did.
- **Keyboard first.** Type a letter in the checkbox (`[!]`, `[<]`, `[/]` ...) and the todo does that. No menus required.

## Use as little or as much as you like

Organized does not ask you to adopt a system. Stay at the first level forever, or grow into the next one on the day you need it.

| Level | What you do | What you get |
|---|---|---|
| **1. Forwarder** | Write todos in your daily note as usual. Change nothing else. | Unfinished tasks carry over to the next day automatically; the old line is marked as forwarded so history stays honest. |
| **2. Organised** | Press `[!]` for priority, `[<]` to schedule for a date, `[*]` to favourite. | The daily note sorts by priority and keeps what you are working on at the top; scheduled tasks arrive on their day. |
| **3. Full workflow** | Add a description and sources, attach projects, repeat tasks, start a timer, break a todo into subtasks by indenting, turn a todo into a standalone note. | A calendar with the time you really spent, project pages with Open / In progress / Done, recurring routines, and notes that came from todos. |

```mermaid
flowchart LR
    A["Write a todo in<br/>today's daily note"] --> B{"Finished<br/>today?"}
    B -- yes --> C["[x] Done"]
    B -- no --> D["Tomorrow's daily note<br/>gets it automatically"]
    D --> B
    A -. "only when needed" .-> E["Priority / schedule"]
    A -. "only when needed" .-> F["Description / sources"]
    A -. "only when needed" .-> G["Projects / recurrence / timer"]
    F -. "grows into" .-> H["Standalone note"]
```

## A tour of the side panel

The side panel is where a todo's memory is shown. The green numbers on each picture match the lists below them; the pictures are rendered from the plugin's own code and styles with sample data, so they are regenerated rather than re-captured when the interface changes.

### Start in the daily note

You do not need the panel to use Organized. Put a letter between the brackets of a todo and it does that thing, then the checkbox goes back to normal:

| Type | What happens |
|---|---|
| `[!]` | Choose a priority |
| `[<]` | Schedule it for a date (or clear the date) |
| `[/]` | Start a timer; its time is recorded |
| `[t]` | Add time: worked or planned, by its times |
| `[*]` | Favourite it |
| `[j]` | Link it to projects |
| `[n]` | Turn it into a standalone note |

Almost everything the panel does to a todo has a letter (the [full list](#marker-reference) is further down). The panel is there for the whole picture, never as a place you are forced to work in.

### Simple on purpose: a task with nothing added

<img src="resources/screenshots/task-minimal-annotated.png" alt="The Task tab for a task with nothing added: a title, a status, an Add details menu and an empty description." width="360">

- **1** · **Status**: open, in progress, completed, canceled or blocked. In progress records the time. Blocked is for a task that cannot move (see `[B]` below).
- **2** · **Add details…**: priority, schedule, timer, recurrence, projects, subtasks, description, sources. Each appears only when you ask for it.
- **3** · **Favourite**: the star, in case this is one to keep close.

That is all a todo costs until it needs more: a title and a status. No empty form with twenty fields; the panel shows only what you chose to use. If this is all you ever want, [stay here](#use-as-little-or-as-much-as-you-like).

### The same task when you used everything

<img src="resources/screenshots/task-annotated.png" alt="The Task tab for a task that uses every card: status, description, subtasks, priority, schedule, a running timer, projects, sources and a strip of squares showing how often it moved." width="360">

- **1** · **Status**, and **2** · **Add details…**: the same two controls as above.
- **3** · **Priority**, **Schedule** (opens the Schedule dialog: every day the task is scheduled for, each with optional times; add, move or remove days and times, or clear the schedule, then Save once; the pill shows the next day and how many more), **Recurring** (shows the rule, e.g. *Every 3 weeks on Thu*; tap to change or stop it) and the task's **Projects** sit together as small pills in one wrapping row, above the description. A project pill takes its faint project colour, is cut short when the name is long, and opens the project note when tapped; the folder button links more projects.
- **4** · **Description** is the text of the task note itself. Description, Subtasks and Timer fold away with their chevron; the choice is remembered for every task, and a folded card keeps a one-line summary. Write `[[Note]]` in it to link any note.
- **5** · **Subtasks** with their progress. Indent a todo under another in your note (Tab) and it becomes a subtask; completing, canceling or forwarding the parent takes the open ones along.
- **6** · Three buttons to **add a subtask**, **link an existing task** or **make this a subtask of another**. Each row has a small unlink button.
- **7** · **Timer**: a line with the time worked and, when you have planned some, the time set aside, and small icon buttons: start or stop the timer, add time by hand (past blocks are worked, future ones planned), and, on a task that does not repeat, set a budget. Below: the budget bars (the task's own and its projects'), the sessions you can correct, and the days and times it is scheduled for (each opens the Schedule dialog; a repeating task, like the one shown, lists its one-off planned blocks instead).
- **8** · **Sources**: links and notes it came from.
- **9** · **Moves**: one small square per time the task was scheduled or carried over. Squares turn from green to red against how often *you* usually carry things over (per project, once a project has enough tasks), and take your accent colour when you picked the date yourself. Hover a square, or open *Details*, to see each move.
- **10** · **Open task note**, **Make standalone note**, **Delete task**.

### Calendar: month, week and day

<img src="resources/screenshots/month-annotated.png" alt="The Calendar tab in month view: the four tabs, the Month, Week and Day switch, month navigation, a selected day and three counters." width="360">

- **1** · The four tabs: **Calendar**, **Task**, **Projects**, **Favorites** (a star).
- **2** · Switch between **Month**, **Week** and **Day**.
- **3** · Move by month, or jump to **Today**.
- **4** · A dot marks a day that has a daily note. Selecting a day opens (or creates) its note; merely browsing months creates nothing.
- **5** · What is **Active**, what you finished **today** and how many **Timers** are running.

<img src="resources/screenshots/week-annotated.png" alt="The Calendar tab in week view: seven rows, one per day, each with bars where tasks were in progress and a done count." width="360">

- **1** · Done out of total tasks for the day.
- **2** · A row per day; tap it to open that day.
- **3** · The bars are the time tasks were in progress, in the colour of their project.

<img src="resources/screenshots/day-annotated.png" alt="The Calendar tab in day view: the day's tasks above a time grid with a block for each stretch of work, a dashed planned block and a line for the current time." width="360">

- **1** · A task of the day with its status, priority, date, star and project.
- **2** · Finished tasks stay in the list, marked done.
- **3** · A plain, unlinked todo from the daily note is listed too; it is labelled *Regular todo*.
- **4** · **Add time worked** by hand, or tap any block to correct it. Tap an empty spot on the grid to plan an hour there; planned blocks have a dashed outline and can be anywhere, including days ahead. A planned block that is over can be logged as worked.
- **5** · The time grid: a block for each stretch of work, overlapping blocks side by side. The dashed block after the now line is planned time (here 16:00–17:30), not yet worked.
- **6** · The line for **now**.

### Projects

<img src="resources/screenshots/projects-annotated.png" alt="The Projects tab: a project filter, project colours and task cards with their project chips." width="360">

- **1** · Filter the tasks by project. With a project chosen, its settings and budgets show under the filter; *All projects* shows only the tasks. A todo you turn into a task inside a project note belongs to that project.
- **2** · With a project chosen: its colour, its time budgets and its note. The colour follows the task everywhere (the week bars, the day blocks, the chips).
- **3** · A task card with status, priority and star, and what brings the task up again: a repeat symbol with its rule, a calendar with its day (red when the day has passed and the task is not in today's note), or *Today* when it is in today's note. **No date** in orange means none of these: a task that is easily forgotten.
- **4** · The project chip, in the project's colour; it opens the project note.

#### Project time budgets

A project can have time budgets, all optional, kept as hours in the project note's properties (choose the project in the **Projects** tab and press *Set budget*, or write them yourself). While you plan, the Schedule dialog and the dialog for a block of time say what the planned time leaves of each budget of the task's projects. A subtask counts toward its parent's projects unless it has its own:

```yaml
organized_budget: 120          # the whole project
organized_budget_daily: 2
organized_budget_weekly: 10
organized_budget_monthly: 30
```

Every task linked to the project then shows one slim bar per budget you set, in its Timer card (which appears by itself): the tracked time of **all** the project's tasks today, this week (by your Obsidian week start), this month or in total, with planned time still ahead lighter (a minute both planned and worked counts once, as worked) and any overrun in red. A task in several projects counts in full toward each of them (nothing is split). A project without budgets shows nothing. Time logged before sessions had dates counts only toward the whole-project budget.

#### Using projects

A project is an ordinary note that Organized has been told is a project. To attach one to a todo:

1. Change the checkbox to `[j]` (`- [j] Plan the launch`). A picker opens with your projects.
2. Tick one or more, then press **Save links** or just close the picker: what you ticked is kept either way. The checkbox goes back to its normal state, and the project shows on the todo and in the **Projects** tab.

**Project notes in a mess?** If a sync left a project note with doubled, missing or misplaced todos, let the sync finish and run the command **Repair tasks and notes…** and choose *Rebuild project notes from their tasks* on one device. The note of every linked project is rebuilt from the tasks linked to it: each task once, under the heading for its status, finished ones included. A missing note is created again when its project still has an open task. Color, budgets and your own text stay; text and todos that stood under a status heading but belong to no task of the project are collected under *Kept from the old note*. Blocks a sync left for a note edited on two devices (`<<<<<<< LOCAL` … `>>>>>>> REMOTE`) are resolved: the tasks are listed once and the words of both sides stay. If an unclosed code block would swallow the list, the whole old text goes there as one code block. The tasks themselves are not changed (only a project link spelled differently from its note is corrected), the notice names each note it left and why, the old text is saved in the plugin folder (`note-backups`), and the notice has Undo.

Writing `[[Launch]]` in the todo's text does not do this: that is an ordinary link and nothing more. To use a note you already have as a project, add one property to it (in Obsidian's Properties view, or at the top of the file):

```yaml
---
organized_type: project
---
```

The value must be exactly `project`. The picker lists only notes that have it, so a note without the property is not shown. If you type the name of such a note into the picker's search box, you are offered *(create)* and a new note is made in the `Projects/` folder inside your task folder, so add the property to your own note first and it appears in the list. Notes made from the picker already have the property, plus **Open / In progress / Ongoing / Done** headings that linked tasks move between as their status changes.

## How it fits Obsidian

Obsidian's strength is that your notes are plain files you own. Organized is built to leave that intact.

- **Files over apps.** Every task is a Markdown note named after its todo (`Tasks/Write the Q1 report.md`) with standard YAML. Uninstall the plugin and you keep every task, readable in any editor.
- **Daily notes are the home base.** Organized works with your existing daily-note setup, folder, filename format and template. It does not replace them or hide them behind its own screen.
- **Links, not silos.** A todo can become a note, belong to project notes, and cite sources, all with ordinary wiki links and properties that Search, Graph, Bases and other plugins can use.
- **Local and quiet.** No account, no server, no tracking. It runs on desktop and mobile.
- **Several devices.** Two devices writing the same daily note before it has synced is what makes sync conflicts. *Settings → Organized → This device* (kept on that device only, never synced) sets a phone or tablet to *Secondary*, which still edits tasks but never creates or fills daily notes (no recurring or scheduled tasks, no carrying unfinished tasks forward), or to *Mirror*, which only shows your tasks and refuses every change with a short notice. Leave your main device on *Main device*. If a day still ends up without its recurring tasks, or with a line twice after a sync, the command *Add missing recurring and scheduled tasks to this daily note*, or *Remove duplicate recurring lines in this note* under *Repair tasks and notes…*, repairs it; Organized also says so, once, when it leaves task notes out (copies that share an id) or sees a doubled line.
- **Composable.** Organized adds behaviour to the Markdown you already write; it does not ask you to leave it.

```mermaid
flowchart TB
    subgraph You["What you write"]
        D["Daily note<br/>- [ ] todo"]
    end
    subgraph Files["Plain files in your vault"]
        T["Tasks/Title.md<br/>YAML + notes"]
        P["Project notes<br/>Open / In progress / Done"]
        N["Standalone notes"]
    end
    subgraph View["Side panel"]
        C["Calendar"]
        K["Task"]
        J["Projects"]
    end
    D <--> T
    T --> P
    T --> N
    T --> K
    D --> C
    P --> J
```

## First run

The first time Organized starts on a fresh install it shows a short **onboarding card**: fifteen steps with small illustrations: the two settings to make first, the idea behind the plugin, the side panel and calendar, showing task properties in the note, the checkbox letters, pressing and holding on a phone, jumping into a checkbox from the keyboard, and how to start and leave. Skip it whenever you like; it appears once. Reopen it with the command **Organized: Show onboarding card** or the **Onboarding card** button in **Settings → Organized → Help**.

After an update, Organized shows a short **What's new** note once, instead of the tour (a fresh install never sees it). The note covers what changed since the last stable release, not the whole history. Reopen it with **Organized: Show what's new**, or switch them off with **Show what's new after updates** under **Settings → Organized → Help**.

## Leaving Organized

Organized never locks your notes in. A task note already reads naturally without the plugin (properties, then the description as plain text, then your sources), and the only thing Organized adds to a todo is a hidden HTML comment holding the task's id. When you want to leave, or just tidy up finished tasks, run **Organized: Retire tasks…** (also under **Settings → Organized → Help**). It opens a window; nothing changes until you press **Retire**, the old text is saved under `note-backups` in the plugin folder first, and **Undo** restores the notes and their names. Run it on one device and let sync settle.

| Choice | Options |
|---|---|
| **Which tasks** | Only completed or canceled tasks older than N days (what the automatic cleanup does), or all tasks. |
| **Todos in your notes become** | A plain todo (title only), or a link to the task note (`- [ ] [[Plan release]]`, marker kept; the link style follows your Obsidian setting). |
| **Task notes** | Keep where they are, rename to the todo title (notes created by recent versions already carry it; only notes still named after an id are renamed), or move to Obsidian's trash. |
| **Properties of task notes** | Keep all, or remove Organized's properties and keep only the title (as the file name) and the text. Properties you added yourself (tags, aliases…) are never removed. |
| **Kept under the todo** | When a task note is removed or stripped, what stays in your daily note as a quote under the todo: nothing, the description, or description, sources and time worked (with the task's projects as links, so that time still counts toward their budgets). |

**What a todo cannot hold.** A retired task is a plain todo, so a **repeat rule** always ends: if the task note stays, Organized turns the repeat off in it (Undo turns it back on), so the next daily note does not bring the todo back. **Planned blocks** and a **time budget** live in the task note, so they are gone once the note is stripped or trashed; the window's last line says how many tasks that affects before you press **Retire**. Project budgets keep counting time worked on retired tasks when it was kept with *description, sources and time worked*; time kept in notes from earlier versions, or with less kept, belongs to no project and drops out of the budget.

Combinations that cannot work are switched for you (removing properties needs the rename; a trashed note cannot be linked to) and a line at the bottom says exactly what will happen. Choosing the trash or removing properties asks once more; a run that trashes notes offers no Undo (restore them from Obsidian's trash). A task that cannot be retired (for example a note that changed while the window was open) is left exactly as it was and reported. **Convert tasks in this note back to todos** does the plain, keep-everything version for one note.

What the window never touches: project notes (their `organized_type`, `organized_start` and `organized_color` properties and the Open / In progress / Ongoing / Done headings) and lines such as `Worked 2026-03-02: 09:00–09:30` under a checkbox, and `[>]` or `[<]` markers. They are ordinary Markdown you can keep or delete.

## Install

**Organized is in the process of being registered as an official Obsidian community plugin.** Until that is approved it does not appear under *Settings → Community plugins → Browse*, so install it by hand:

- **With BRAT** (recommended; it also keeps the plugin up to date): in the BRAT plugin choose *Add Beta Plugin*, enter **`davadev/Organized`** and pick the latest release.
- **Manually:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/davadev/Organized/releases/latest) into the `.obsidian/plugins/organized/` folder of your vault, restart Obsidian and enable *Organized* under *Settings → Community plugins*.

Try it in a **test vault** first if you like; your notes stay plain Markdown either way.

**Daily notes.** By default Organized follows the folder, filename format and template of the core Daily Notes plugin (or Periodic Notes, when its daily notes are on), so a new install needs no setup; it is read from those plugins' settings, which have no public API, so only values that are valid are used, and when neither plugin has a setup Organized falls back to its own. Under **Settings → Organized → Daily notes**, *Daily-note source* switches to *Custom settings*, which use **Daily-note folder** and **Filename format** below it; installs that saved those settings before this option existed keep them as custom. With *Custom settings*, or as the template when the plugin has none, set **Daily-note template** to a note such as `Templates/Daily.md` so daily notes Organized creates (for example when scheduling to a new date) start from it; `{{date}}`, `{{date:FORMAT}}`, `{{time}}`, `{{time:FORMAT}}` and `{{title}}` are filled in. Task files default to `Tasks/` (visible Markdown, not a hidden `.tasks` directory).

**Planned time** is not worked time: it lives in its own list on the task. With *Start tasks at their planned time* on (off by default, under Task behavior), while Obsidian is open a task's timer starts when its planned block begins (timed from the block's start, also when Obsidian notices later) and stops at the block's end, with a notice; blocks back to back count as one. So the planned time counts as worked only while the task is in progress: stop it during the block and that block does not start it again; start it again and it still stops at the block's end. Any timer still running when a planned block of its task ends stops there, also one started before the block; one started outside planned time is left alone. Moving or deleting the block stops its timer at once, and a block saved while it is already under way starts the timer from that moment; an edit never takes away time already tracked. Recurring tasks work the same way, and can have *planned times* in their Repeat dialog: times of day planned for them on every day they repeat, from today on, with no daily note needed (tap a repeating block in the day view to change that day alone or every day; ticking today's todo done ends today's planned time). The times follow each device's clock, so two synced devices in different time zones each plan them at their own local time. A recurring task has no time budget of its own; its projects' day, week and month budgets count its repeating time, the whole-project budget does not. Scheduling with a time adds a planned block on that day; rescheduling moves the day's blocks that have not begun (clearing the date removes them), and a block planned on a later day for a task with no date schedules it for that day. In a budget, a minute both planned and worked counts once, and planned time counts only from now on: once a block is over, only the time really worked remains.

**Times in the note.** A scheduled day's todo shows that day's planned times after its title (`Report · 10:00–11:00`), kept up to date by the plugin in today's and later notes; tap them in Live Preview to open the Schedule dialog. Planned blocks are stored as readable local text in the task note (`planned_sessions: ["2026-11-18 10:00–11:00"]`); worked sessions keep exact timestamps.

**Several days.** A task can be scheduled for up to 60 days, each with its own times; they are kept in the task note (`scheduled_dates`, with `scheduled` the next one, so a note with one day looks as before). Daily notes for later days are not made ahead: the todo goes into a day's note when it is made, and the day view lists what is scheduled for a day without a note. Ticking the todo on any day completes the task. Budgets count the times of every day from now on. Keep Organized up to date on every device: an older version sees only the next day.

**Auto-forward is on by default.** Opening today's daily note carries the latest unfinished non-recurring tasks forward (also when a later day is scheduled; a todo scheduled away to a day still ahead waits for it), updates their schedule and marks prior occurrences forwarded; it does not create today's note on a timer. Recurring `[f]` occurrences are skipped because recurrence creates their next daily-note occurrence. Turn auto-forward off in settings if unwanted. A formatted batch summary offers Undo. **Show scheduled date link** controls date links globally and is on by default.

Click the ticked-list icon in the ribbon or run **Organized: Open inspector**. Its tabs, shown as icons at the top right, are Calendar, Task, Projects and Favorites (a star). Selecting a day in the month view explicitly opens/creates its daily note. The **Week** and **Day** views show tasks and the time they were In Progress (recorded from the moment you update); they never create notes. A later day whose note is not made yet counts (Week) or marks (Month) the tasks scheduled for it. Merely browsing months creates nothing. Time worked can be added or corrected by hand: the **+** beside the Day view's Time heading, a tap on a block, or the Task tab's Timer card, whose foldable Sessions list shows every session newest first by day.

Task notes written by older betas were named after an id; one automatic step, once after updating, renames them after their todo (a backup of the plan is saved in the plugin folder and the notice has Undo). Update Organized on all your devices at the same time, because an older version looks for task notes by their id. *Rename task notes to their titles* under **Repair tasks and notes…** runs it again.

The Task tab keeps your selection while you scroll or edit the sidebar. When the cursor is not on a task, it lists task lines from the current note; tap a linked task to jump the editor cursor there and show its details. Optional cards show populated details or the section you request with a shortcut or **Add details…**; history and references are collapsed. Editing the title or any task note section happens inline in the sidebar, with Save and Cancel above the field so the mobile keyboard cannot cover them. **Description** is the text of the task note itself, so write `[[Note]]` in it to link any note; it shows as a clickable link when you are not editing. **Sources** (external links and `[[notes]]`) sit below it. Task notes from older versions (with `## Description`, `## Notes`, `## Idea` headings) are rewritten once after updating, with a backup and an Undo button, so the description becomes the plain text of the note. The Projects tab is grouped into Favorites, Projects and Canceled cards with a project filter and counts. Use **Delete task** on the Task tab to confirm removal of the canonical note and all linked occurrences. Fully restart Obsidian after updating to refresh the setting groups.

## Link or create tasks

Typing a new `- [ ] ` or inserting one with Obsidian's mobile checkbox toolbar opens the native task picker. Choose an existing unfinished task (completed and canceled ones are not listed), **Create new task**, or **Keep as regular todo**. The last option closes the picker and leaves an ordinary unlinked checkbox. Pasted task blocks are not converted automatically. Use **Attach/create task** on an existing checkbox; **Duplicate as new task** creates an independent ID. Copying or cutting a whole todo (from its checkbox to the end of its title) takes its task along; if the paste leaves the task on two lines of one note, a notice says so, and its status does not change until you delete one copy. Missing links are never silently replaced. Markdown links in task titles and task-note sections open from the picker and inspector; title editing keeps the raw Markdown syntax.

To turn a single task back into a regular todo, put the cursor on it and run **Organized: Convert this task back to a regular todo**. The todo keeps its text and state in every note that shows it, and its task note moves to Obsidian's trash, so nothing is left behind; deleting the hidden id by hand would leave the task note.

Run **Organized: Convert unchecked todos to tasks** on a regular note to convert its ordinary unchecked todos into canonical tasks. It confirms first, skips linked, completed, in-progress and empty items, and preserves indentation and line endings. To leave Organized, see [Leaving Organized](#leaving-organized): **Organized: Retire tasks…** turns tasks back into ordinary Markdown with options, and **Convert tasks in this note back to todos** does the simple version for one note.

Each canonical task is a note in `Tasks/` named after its todo (`Write the Q1 report.md`; a counter is added when a name is taken, and names are unique across the vault so `[[links]]` stay unambiguous), identified by the `id` in its properties, never by its file name, so renaming the note by hand is safe. It has its properties in standard YAML and the description as the note text, followed by an optional `## Sources` heading, so the note reads naturally even without the plugin. Each occurrence carries a hidden HTML comment with the task's id. A copied ID remains the same task. Selected properties render read-only in Reading/Live Preview; no generated dates/properties are written into occurrence source. The inspector edits the canonical note.

**Subtasks.** Indent a linked todo under another todo (Tab, as in any Obsidian list) and it becomes that todo's subtask: the same picker asks which task it is, and the parent's task note lists it in its properties as a link (`subtasks: ["[[Buy milk]]"]`), so the relation reads naturally even without the plugin. The nesting in the note is the truth: indenting, outdenting, moving or deleting a todo line updates the lists a moment after you stop typing, and *Repair subtask links in this note* under **Repair tasks and notes…** redoes it for a note edited somewhere Organized was not running. **Organized: Add subtask** (or the `[+]` marker) inserts an empty indented todo under the one at the cursor. Turn on **Subtask progress** under Rendered task properties to see `2/3` beside a parent (gray at none, accent partway, green when all are done; canceled subtasks are not counted); the Task tab shows a **Subtasks** card with the same progress, a toggle per subtask, **Add subtask**, a *Part of* link from a subtask back to its parent, and a row of small icon buttons (add a subtask, **Link existing task…**, **Make subtask of…** or **Remove from parent**) that record the relation in the properties and indent the todo under its parent in every note that has both (a notice offers Undo). *Indent subtasks under their parents* under **Repair tasks and notes…** does the same for every relation that was made before, once automatically after updating. Organized indents with what Obsidian's Tab key writes (a tab, or the spaces of your *Indent* setting when *Use tabs* is off). Completing a parent completes its subtasks that are still open or in progress, and canceling it cancels them; done and canceled subtasks are never changed, reopening a parent changes nothing, and a notice with **Undo** names what changed. When the last open subtask is done nothing happens to the parent, but its progress turns green and the Task tab offers **Complete parent**. Forwarding or scheduling a parent (the `[>]` and `[<]` markers, the panel, and the automatic carry-over to today) takes the subtasks that are still open or in progress along, indented under it in the new note; done and canceled ones stay behind as the record. A subtask moved on its own goes under its parent when the new note has it. Sorting keeps subtasks among their own siblings. Recurring tasks cannot be parents or subtasks. A todo nested under a plain todo, or typed as **Keep as regular todo**, is not a subtask.

In **Settings → Task storage**, **Keep completed tasks (days)** optionally sets retention from the date a task is completed or canceled. It defaults to `0` (disabled). When enabled, cleanup runs while opening today's daily note: linked checkboxes are unlinked and the canonical task files move to Obsidian's trash. Open/in-progress, recurring, and legacy completed tasks without a recorded completion date are preserved. Keep a vault backup and confirm Obsidian's trash preference before enabling automatic cleanup.

**What retired tasks keep** chooses what the checkbox leaves behind: *the title only* (default), *add description* (the description as a quote under the checkbox) or *add everything* (also sources, plus one line per day of time worked, such as `- Worked 2026-03-02: 09:00–09:30, 10:00–10:20 (50 min)`). It is written under the latest daily note only and reads as ordinary nested list items. The Day and Week views read those `Worked` lines back, so time blocks of retired tasks stay on the calendar; only the daily notes of the viewed days and the following month are read, and each is read once until it changes.

**Rendered properties are compact symbols** (Settings → Organized → Rendered task properties, where *Alignment* puts them right after the text or at the right edge of the line), each with a screen-reader label: a yellow star when starred (gray when not), a green repeat sign when recurring (gray when not), a flag coloured by priority, a status icon, a timer with the time (`45 min`, `1h 13min`; green while running), the created date and the number of moves. Project links show the project name only, in the project's colour, and open the project note. With sorting on, open todos come first (in-progress on top, then by priority, none included), followed by done, canceled, forwarded and scheduled ones; a plain bullet between todos (such as the link a todo leaves after becoming a note) does not split the list.

Identity and recurrence comments stay hidden in Live Preview, including the line being edited. Switch to source mode to inspect the original Markdown.

<a id="marker-reference"></a>

| Marker | Action |
|---|---|
| `[<]` | Opens the Schedule dialog: the days the task is scheduled for, each with optional times (several a day). Quick *Today*, *Tomorrow*, *Next week*; a date with an optional time; length buttons; × removes a day or a time; changing a day's date moves it. *Save* writes it all as one change (one Undo), *Clear schedule* takes every day away. Type `[<]` again on a scheduled todo to see and change its days. The todo is marked `[<]` where it was scheduled from, and goes into each day's daily note (a later day's when its note is made). Open subtasks travel with the first day and with a day that moves |
| `[>]` | Forward to tomorrow; daily origin stays gray, undated origin stays active. Open subtasks travel with it |
| `[/]` | Start durable wall-clock timer; complete or clear to stop/log. Changing the `/` to anything else, or deleting the line, stops the timer too and a notice says so |
| `[!]` | High/medium/low/none priority, constrained sort, then clear |
| `[a]` | Open the Description section for inline editing (autosaves), then clear. A picture pasted there is saved in your attachment folder and embedded |
| `[x]`, `[ ]` | Complete/reopen; stop active timer idempotently. Completing also completes the todo's open [subtasks](#link-or-create-tasks) |
| `[-]` | Reversible cancellation; recurring dates cancel independently. Also cancels open subtasks. |
| `[*]` | Toggle favorite |
| `[s]` | Open the Sources section for inline Markdown references (URLs/Obsidian links, optional labels/citations) |
| `[j]` | Multi-select project notes; missing selected notes are created in the `Projects/` folder inside the task folder with `organized_type: project` and an `organized_start` date in their frontmatter and **Open / In progress / Ongoing / Done** headings that linked tasks move between as their status changes, and only such notes are listed. In the picker, the arrow keys and Tab move through the search box, the list and Save links, Enter ticks a project, Enter in the search box picks the best match and Ctrl/Cmd+Enter saves. Closing the picker any other way also keeps what you ticked; with nothing changed it only puts the marker back. A project can have a colour (`organized_color: "#rrggbb"`, set from the Projects tab) shown as a dot beside its name on task cards and as the fill of its blocks in the calendar |
| `[n]` | Make a standalone note: asks for a folder, optional tags and an optional template, creates a note titled after the todo holding its description (then sources), and replaces the todo with a link to it. If a note of that name exists you can number the new one or link the existing one. The task's other copies are removed and its task note moves to Obsidian's trash. Also on the Task tab as **Make standalone note** Tracked time is kept: a running timer is logged, and a task with tracked sessions keeps a hidden task note so the calendar still shows (and links to) its time. |
| `[t]` | Add time (a block that has ended is saved as time worked, one still to come as planned time): asks for a start and an end (on the day of the daily note, 9:00–10:00 to begin with), logs the block on the task and the calendar, then restores the todo's own marker, also when you close the dialog without saving |
| `[+]` | Add a subtask: puts the todo's own marker back, inserts an empty indented todo under it (after its existing subtasks) and asks which task it is, like **Organized: Add subtask**. Needs the note open in the editor, so it is not offered in Reading view |
| `[B]` | Blocked: for a task you cannot progress, because you wait on someone or something (*waiting*) or it could be done now but is not a priority (*backlog*). A dialog asks which, how many days until it resurfaces and what it does then; it remembers your answers for that task, and Settings → Task behavior holds the defaults (3 days, remind). The todo shows an hourglass, sorts below open todos, and is not carried forward or scheduled. When it is due, **remind** writes the blocked todo into the daily note and the task stays blocked: it is not carried to the next day, and comes back one interval later (again and again, until you change its status), **open** writes it as an open task and clears the block. A busy note is retried on the next check that day. Due subtasks appear under their parent when that parent also resurfaces or is carried into today's note; otherwise they appear on their own. Any other status ends the block. While a task is blocked the Task tab shows one small pill (why and every how many days; hover for the next day and mode) that opens the dialog to change them. Successfully planning time for a blocked task (a block in the day grid, `[t]`, or the Schedule dialog) opens it again, with a notice; a rejected save leaves it blocked. A recurring task cannot be blocked; cancelling the dialog puts the marker back. In a project note a blocked todo stays under *Open* |
| `[r]` | Opens the Repeat dialog: one tap for every day, weekday, week, month or year, or set your own (every 3 weeks on Mon and Thu). An optional **Last day** ends the repeat: the todo appears up to and including that day, and the next day the repeat is switched off and the task is an ordinary one (its status and todos stay; an unticked last todo is carried forward like any unfinished one). The last day must be today or later and a day the rule still reaches. The task then appears in the daily notes that rule produces, existing and newly created; the marker is cleared after a choice and put back if you dismiss the dialog |

**On a phone or tablet**, you do not need the keyboard for these: in a daily note, press and hold a todo's checkbox and a menu lists the markers above that act (not the formatting-only letters). Choosing one is the same as typing it in the checkbox. A plain todo offers only Open, Done, In progress and Cancel, and stays a plain todo. It works in Live Preview and Reading view; tapping outside the menu closes it without ticking anything; the setting *Long-press marker menu* turns it off.

**On a phone's buttons.** With Obsidian 1.16 you can put any command on the navigation bar or the editor toolbar (*Settings → Interface*). Those buttons show only an icon, so each Organized command has its own; **Open inspector** has the plugin's ticked list.

**From the keyboard.** The command **Organized: Edit checkbox marker** puts the caret on the marker of the todo you are on, with the character selected, so the next key you type replaces it exactly as if you had clicked into the checkbox (`x` completes, `/` starts, `>` forwards…). It has no default key, so it cannot clash with one you use: bind your own under Settings → Hotkeys (searching *Edit checkbox marker*), for example `Alt+X`; Obsidian warns you if the combination is taken.

**Plain todos stay plain.** The markers act on todos linked to a task. In a regular todo any marker is just that character: no task is created and nothing is asked. To make one a task, put the cursor on it and run **Attach/create task**.

Only the markers above act. Every other character, including the old action letters `[i]`, `[I]`, `[?]`, `["]`, `[b]` and `[f]` and the theme glyphs `[d]`, `[p]`, `[k]`, `[l]`, `[S]`, `[c]`, `[w]`, `[u]`, `[D]`, `[P]`, `[M]`, is **formatting only**: it shows its icon and never changes metadata or storage. Use them freely to style a todo without side effects. Things-style glyphs are bundled, so the Things theme is not required.

Historical daily checkboxes remain historical. Non-recurring status changes propagate to today/future daily notes and undated/project references, not prior days. Recurring dates are independent; stopping or changing a repeat removes only uniquely identified generated future copies that are still untouched (not ticked or edited). **Repeating.** Type `[r]` (or tap the Recurring pill) to open the Repeat dialog. The buttons at the top are one tap each: *day*, *weekday*, *week on <today's weekday>*, *month on the <today's date>* and *year*. Below them, *Every [number] [days, weeks, months or years]* sets anything else; weeks show a button per weekday, months a day of the month (or the last day), and a line in plain words ("Every 3 weeks on Mon, Thu") says what will happen before you press Save. *Stop repeating* appears when the task already repeats. The rule is kept in the task note as `recurrence: every 3 weeks on thu` next to `recurring: true`; a task with only `recurring: true` (or a rule that cannot be read) still repeats every day. Intervals count from the day the repeat started, weeks from Monday, and a day past the end of a short month (the 31st) falls on its last day. A daily note made in Obsidian gets the task when its date matches; a note created by another device or after the fact is not back-filled. Organized recognises daily notes by its own *Daily note folder* and *Daily note format* settings, so a note another plugin (Periodic Notes, Calendar, Templater…) names differently is not seen as a daily note and gets nothing; a plugin that fills the note from a template right after creating it can overwrite the added line, and setting the rule again puts it back. Multiple tasks may have running timers; no background writes or ticking process is required.

See [documentation](docs/index.md), [safety/architecture](docs/architecture.md), [testing](docs/testing.md), [release manual](docs/releasing.md) and [third-party licenses](THIRD_PARTY_NOTICES.md). MIT; project by **davadev**. Calendar Plus is the calendar design reference; Things/Minimal and credited upstream MIT icon projects supply the checkbox artwork.
