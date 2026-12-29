/**
 * What the one-time "What's new" popup says after an update, and which notes a person is shown.
 *
 * Shown once per device per release: `settings.lastSeenVersion` remembers the newest version the person has been told about
 * (never synced on purpose), and `notesToShow` picks the entries newer than that and not newer than the version that is
 * running. Only the `X.Y.Z` part is compared, so every beta of a version counts as that version: a tester sees its note on the
 * first beta that has it, not again on later betas or on the stable release. Notes stack within a minor line so a device that skipped a release is told about each: never delete an
 * earlier entry of the line you are in (`npm run check-release` fails if you do). A fresh install is told nothing, it gets the
 * onboarding card instead. See docs/onboarding-and-whats-new.md.
 */
import type { FigureId } from "../onboardingFigures";
import type { ShotId } from "./shots";

export interface ReleaseNoteItem {
  title: string;
  text: string;
  /** A small illustration drawn from real interface elements (see onboardingFigures.ts). */
  figure?: FigureId;
  /** A real crop of the plugin's panel (see shots.ts); use it where the thing is a part of the plugin's own interface. */
  shot?: ShotId;
}

export interface ReleaseNote {
  /** The release this note belongs to, `X.Y.Z` (no prerelease suffix). */
  version: string;
  title: string;
  intro: string;
  items: ReleaseNoteItem[];
}

export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "0.3.0",
    title: "What's new in Organized 0.3.0",
    intro: "Smoother choosing on a phone, and ready for Obsidian 1.16.",
    items: [
      { title: "Spot forgotten tasks in the Projects tab", text: "Every task there now shows what brings it up again: a repeat symbol with its rule, a calendar with its day, or Today when it is in today's note. A day that has passed is red. No date in orange means the task has none of these and is easily forgotten." },
      { title: "Project settings where you expect them", text: "Choose a project in the Projects tab to set its colour and budgets or open its note. With All projects chosen you see only the tasks." },
      { title: "Repair project notes", text: "If a sync muddled your project notes, run the command Repair tasks and notes… and choose Rebuild project notes. Each task is listed once under its status, and your own text stays. The other repairs moved into the same list; if you had a hotkey for one, set it for the new command." },
      { title: "Tick a project, tap outside, done", text: "The project picker keeps what you ticked however you close it: a tap outside, Back, Esc or Save links. Before, a tap outside dropped the choice and left the todo looking done. To undo a choice, open the picker again and untick it." },
      { title: "Paste pictures into a description", text: "Copy a picture and paste it while you edit a task's Description in the side panel. It is saved with your other attachments and shown in the description; there is no need to open the task note." },
      { title: "An icon for every command", text: "Put Organized commands on your phone's navigation bar or editor toolbar (Settings → Interface) and tell them apart by their icons. The panel and its ribbon button now show a ticked list, so they no longer look like the daily note's calendar." },
      { title: "Notices you can read at a glance", text: "Every notice now has a short bold title that says what happened and a smaller line that explains it. When unfinished tasks come along to today, it says how many and names the first ones. On a phone, notices use Obsidian's own style." },
      { title: "Closing a dialog leaves the todo as it was", text: "Close Priority, Add time or Make a standalone note without choosing and the checkbox goes back to what it was. A task in progress also stays in progress when you set its projects or priority from the checkbox." },
      { title: "Regular todos stay regular", text: "Typing a marker such as `/` or `x` in a todo you kept regular no longer turns it into a task or asks about one. To make it a task, put the cursor on it and run the command Attach/create task." },
      { title: "Editing around a todo is safe", text: "Adding or deleting a line above a task no longer forwards, completes or schedules it again. Setting a priority or adding time on a habit you ticked today keeps the tick, and Undo no longer brings back a todo whose task you deleted." },
      { title: "Turn one task back into a regular todo", text: "Made a task by accident? Put the cursor on it and run Convert this task back to a regular todo. The todo keeps its text and state, and its task note moves to the trash, so nothing is left behind." },
      { title: "Ready for Obsidian 1.16 on phones", text: "Obsidian's new phone interface can show the side panel separately from your note. The keyboard still makes way for the panel, and the project picker still fits above it." },
    ],
  },
  {
    version: "0.2.0",
    title: "What's new in Organized 0.2.0",
    intro: "A new status for tasks that are stuck, and fixes for tasks that vanished, timers that ran on and statuses that flipped back.",
    items: [
      { title: "Blocked tasks that come back when you want them", text: "Type `[B]` in a todo (or press and hold its checkbox on a phone and choose Blocked) when a task cannot move: you are waiting for someone, or it is simply not a priority now. Say which, and every how many days it should return. The todo leaves your notes and sorts below open ones. When it is due, it comes back as a reminder that stays blocked (and is gone from the notes until the next interval is over) or as an open task, as you chose. Update every device you use first: an older version reads a blocked task as open. Planning time for a blocked task opens it again. Organized remembers the interval and choice for that task; Settings → Task behavior sets the defaults." },
      { title: "A last day for a repeat", text: "The Repeat dialog (`[r]`, or the Recurring pill) has an optional Last day. The todo appears up to and including that day; the next day the repeat is switched off and the task is an ordinary one, with its status and todos as they were. A day that is over, or one the rule never reaches, is refused. Update every device first: an older version ignores the last day and keeps repeating." },
      { title: "Fewer lost todos and runaway timers", text: "Forwarding with `>` from a note of a later day goes to the day after that note. One task that cannot be written no longer keeps other timers running past their planned time, a timer left running for days stops at its block's end, and the panel's timer and subtask buttons no longer flip a status you had just changed in the note." },
      { title: "Blocked subtasks stay with due parents", text: "When a blocked parent and its subtask both resurface in a daily note, the subtask appears beneath its parent even when its title sorts first." },
      { title: "A new day starts in order", text: "Tasks carried into a new daily note, or scheduled for it, are ordered like the rest of your notes: the running one first, then by priority, blocked and finished ones last. On a phone the project picker now stays above the keyboard and the Schedule dialog only scrolls up and down." },
      { title: "Cancelling no longer flips back", text: "When a sync left the same todo on two identical lines of a note (for example under two Ongoing headings in a project), changing its status was refused and flipped back. An extra line that reads exactly alike and has nothing nested under it is now removed, with a notice naming the note. Switching a repeat off also removes its hidden repeat comment from the copies that stay, and finding a task's todos waits less on a big vault, and the note you are typing in no longer scrolls by itself." },
      { title: "Blocked reminders survive a busy note", text: "If a due reminder cannot be written while a daily note is changing, opening that note again retries it. A blocked subtask also stays beneath its open parent when that parent is carried in from yesterday, even if today's note was made ahead of time. A rejected change to planned time no longer opens the blocked task." },
    ],
  },
  {
    version: "0.1.6",
    title: "What's new in Organized 0.1.6",
    intro: "A maintenance update. These are the changes since 0.1.5.",
    items: [
      { title: "Security updates to development tools", text: "Organized updated the tools it is built and tested with, to close published security advisories. Nothing in the plugin you run changed, and your tasks and notes are untouched." },
    ],
  },
  {
    version: "0.1.5",
    title: "What's new in Organized 0.1.5",
    intro: "Moving todos between headings keeps their task. These are the changes since 0.1.4.",
    items: [
      { title: "Copy or cut a todo and it stays the task", text: "Select a todo from its checkbox to the end of its title (with the handles on a phone, or a drag on a computer) and copy or cut it: pasted under another heading it is still the same task, with its status, time and projects. Selecting only words of the title copies just those words." },
      { title: "One task, one line in each note", text: "When a paste puts a task on a second line of the same note, Organized says so at once. Until you delete one copy, its status does not change: a ticked copy is unticked again and a notice names the note. For a separate task, use Duplicate as new task. If you keep the same task on two lines of one note on purpose, tell us in an issue on GitHub." },
      { title: "Planned time is tracked time", text: "With Start tasks at their planned time on, a task's timer now starts when its planned block begins and stops when the block ends, recurring tasks too, so a block you spend on it counts as worked. Stop it during the block and it stays stopped; start it again and it still stops at the end. Budgets count a minute once, and once a block is over only the time you really worked." },
      { title: "Schedule several days and times", text: "Type [<] on a todo, again on one already scheduled, or tap the Schedule pill: one dialog lists every day the task is scheduled for, each with optional times. Add Today, Tomorrow or Next week in a tap, pick lengths instead of end times, move or remove days and times, and Save once (one Undo). Each day shows how much is planned on it, and its todo in that day's note shows the times (Report · 10:00–11:00). Later days' daily notes are no longer made ahead of time, and planned times are stored as readable text in the task note. Update Organized on every device." },
      { title: "Plan against your project budgets", text: "The Schedule dialog and the dialog for a block of time show what the planned time leaves of each budget of the task and its projects (this week, this month, the whole project). Pick a project in the Projects tab to see its budgets there. A todo turned into a task inside a project note belongs to that project, a subtask counts for its parent's, and the Week and Month views show the days you planned ahead." },
      { title: "Planned times for recurring tasks", text: "Give a recurring task planned times in its Repeat dialog, like 08:00–17:00 on weekdays, and every day it repeats has that time planned, with no daily note needed: with Start tasks at their planned time on, the timer starts and stops with it, and project day, week and month budgets count it. Tap a block in the day view to change that day alone or every day. A recurring task now uses its projects' budgets instead of one of its own." },
    ],
  },
  {
    version: "0.1.4",
    title: "What's new in Organized 0.1.4",
    intro: "Repeat rules, planned time and budgets, and safer use on several devices. These are the changes since 0.1.3.",
    items: [
      { title: "Repeat rules", text: "Type [r] in a todo, or tap the Recurring pill, to choose how it repeats: one tap for every day, weekday, week, month or year, or set your own, such as every 3 weeks on Monday and Thursday, with a form that says the result in words. The rule is saved in the task note, and the task shows up in the daily notes that match it.", shot: "repeat" },
      { title: "Plan time ahead", text: "Tap an empty spot on the Day grid, or use Add time with a time still to come, to set aside time for a task today or on a day ahead. Planned blocks are dashed and never count as worked time; one that is over can be logged as worked. The task's Timer card shows Tracked so far and Planned, so you can compare your estimate with what it took. A setting under Task behavior (off by default) sets a task in progress when its planned block begins.", shot: "plan" },
      { title: "Time budgets", text: "Set a budget on a task's Timer card, or a total, daily, weekly or monthly budget on a project (Projects tab, or the project note's properties). A slim bar shows tracked and planned time against it, with what is left in words; go over and it grows red. No budget, no bar.", shot: "timer" },
      { title: "A calmer task panel", text: "Priority, schedule, recurring and projects are small pills in one row, the Timer is one line with icon buttons, and Description, Subtasks and Timer fold away and stay folded for every task. Tap a project pill to open its note." },
      { title: "Follows your daily note", text: "Organized uses the folder, filename format and template of the core Daily Notes plugin (or Periodic Notes) automatically (Settings → Organized → Daily notes switches back to custom values; installs that already set them keep them). Open or create a daily note and the side panel's calendar moves to that day; paging the day view on a desktop opens that day's note, and on a phone it opens when you close the panel." },
      { title: "Several devices without sync conflicts", text: "Settings → Organized → This device: set a phone or tablet to Secondary (it edits tasks but never creates or fills daily notes) or Mirror (view only; every change is refused with a notice). The choice stays on that device. Use it where a daily note may be opened before your main device has synced it.", figure: "devices" },
      { title: "Repairs for recurring tasks", text: "Two commands: Add missing recurring tasks to this daily note, and Remove duplicate recurring lines (for a note two devices both filled; now under Repair tasks and notes…). Task notes that Organized has to leave out, such as sync conflict copies, are now named in a notice instead of silently not repeating. Find both under Ctrl/Cmd+P.", figure: "repairs" },
      { title: "Project picker from the keyboard", text: "Arrow keys and Tab move through the search box, the projects and Save links, Enter ticks one, Enter in the search box picks the best match and Ctrl/Cmd+Enter saves. On a phone the list stays above the keyboard so every project can be reached." },
      { title: "Steadier on a phone", text: "Tapping outside the press-and-hold menu closes it without ticking the todo, and a todo's priority and projects that do not fit its line stay right-aligned on a row of their own." },
    ],
  },
  {
    version: "0.1.3",
    title: "What's new in Organized 0.1.3",
    intro: "A fix for subtasks.",
    items: [
      { title: "Edit checkbox marker works on subtasks", text: "The command Edit checkbox marker now selects the marker of a subtask at any depth, indented with spaces or tabs. Before, it only worked on top-level todos and said to put the cursor on a todo line." },
    ],
  },
  {
    version: "0.1.2",
    title: "What's new in Organized 0.1.2",
    intro: "Faster on your phone, and a quicker way into the checkbox from the keyboard.",
    items: [
      { title: "Press and hold a checkbox on your phone", text: "In a daily note, hold a todo's checkbox and a menu offers the markers that act: done, in progress, schedule, priority, projects, add time and more. Choosing one is the same as typing its letter. Turn it off under Settings → Task behavior.", figure: "press" },
      { title: "The [+] marker adds a subtask", text: "Type `+` in a checkbox, or choose Add subtask in the phone menu: an empty indented todo appears under it and the task picker opens." },
      { title: "Jump into a checkbox from the keyboard", text: "The command Edit checkbox marker selects the marker of the todo you are on, so the next key you type replaces it. It has no default key: bind your own under Settings → Hotkeys, for example `Alt+X`.", figure: "hotkey" },
      { title: "Projects, explained", text: "The README now has a short section on projects, and the project picker says why only notes with the property `organized_type: project` are listed." },
      { title: "A tour for new installs, this note for updates", text: "The welcome tour now appears only on a fresh install (reopen it with Show onboarding card). After an update you see a short note like this one, once. Reopen it with Show what's new, or switch it off under Settings → Help." },
    ],
  },
];

/** `[major, minor, patch]` from "0.9.0" or "0.9.0-beta.7"; null when it is not a version. */
export function baseVersion(version: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compare(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Every note not newer than `current`, oldest first. */
function upTo(current: string, notes: ReleaseNote[]): ReleaseNote[] {
  const cur = baseVersion(current);
  if (!cur) return [];
  return notes
    .filter((n) => {
      const v = baseVersion(n.version);
      return v !== null && compare(v, cur) <= 0;
    })
    .sort((a, b) => compare(baseVersion(a.version) as [number, number, number], baseVersion(b.version) as [number, number, number]));
}

/**
 * The entries to show: newer than `lastSeen`, not newer than `current`, oldest first, so someone who skipped a release is
 * told about both in the order they happened. An empty or unreadable `lastSeen` is not "the whole history": a device that
 * has never been told anything gets the note of the running release only. An unreadable `current` shows nothing rather
 * than guessing.
 */
export function notesToShow(lastSeen: string, current: string, notes: ReleaseNote[] = RELEASE_NOTES): ReleaseNote[] {
  const seen = baseVersion(lastSeen);
  if (!seen) {
    const latest = latestNote(current, notes);
    return latest ? [latest] : [];
  }
  return upTo(current, notes).filter((n) => compare(baseVersion(n.version) as [number, number, number], seen) > 0);
}

/**
 * What the "Show what's new" command opens: the note of the running release, i.e. what changed since the last stable one,
 * not the history of the line. The popup after an update shows each release only once; this is the way back. A version
 * without a note of its own falls back to the newest note there is.
 */
export function notesOfLine(current: string, notes: ReleaseNote[] = RELEASE_NOTES): ReleaseNote[] {
  const latest = latestNote(current, notes);
  return latest ? [latest] : [];
}

/** The newest note that is not newer than `current`. */
export function latestNote(current: string, notes: ReleaseNote[] = RELEASE_NOTES): ReleaseNote | null {
  const all = upTo(current, notes);
  return all.length > 0 ? all[all.length - 1] : null;
}
