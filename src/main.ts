import { Editor, MarkdownView, Platform, Plugin, TFile, TFolder, WorkspaceLeaf } from "obsidian";
import { notify } from "./notice";
import { Transaction } from "@codemirror/state";
import { EditorView, ViewUpdate } from "@codemirror/view";
import { BLOCKED_MARKER, duplicateRepeats, parentIds, parseTasks, sameNesting, unclearIds, NOTE_MARKER, NoteSection, PROJECT_MARKER, RECURRING_MARKER, SECTION_MARKERS, SUBTASK_MARKER, TaskLine, TIME_MARKER, writeNoteSection } from "./codec";
import { DEFAULT_SETTINGS, elapsed, localDate, markerOf, object, Settings, Status, Task, WorkSession } from "./model";
import { settingsFrom } from "./model";
import { BUDGET_KEYS, BudgetPeriod, projectName, Repository } from "./repository";
import { anchorOf, explicitRule, taskRule } from "./recurrence";
import { Context, report, TaskService } from "./service";
import { formatMinutes } from "./sessions";
import { plansIn } from "./plans";
import { budgetUse, overlap, PERIOD_LABELS, plannable, projectUse } from "./planning";
import { loadRole, MirrorError, Role } from "./device";
import { BlockedModal, ConfirmModal, isKeepAsTodo, ScheduleModal, NoteConversionModal, OnboardingModal, PriorityPicker, ProjectPicker, RecurrencePicker, RetireModal, SessionModal, TaskPicker, WhatsNewModal, type Repair, RepairPicker } from "./modals";
import { notesOfLine, notesToShow, ReleaseNote } from "./whatsNew/releaseNotes";
import { OrganizedInspectorView, PLUGIN_ICON, VIEW_TYPE } from "./view";
import { OrganizedSettingsTab } from "./settings";
import { editorExtension, reading, refreshEditor } from "./render";
import { crashStatePath, decideOnLoad, DEFAULT_CRASH_STATE, readCrashState, writeCrashState } from "./crashGuard";
import { DataSafety } from "./safety";
import { isDestructive, normalizeRetire } from "./retire";

/** How long after the layout is ready the first-run card waits, so it does not open under the settings window that switched the plugin on. */
const FIRST_RUN_DELAY_MS = 1500;
/** A synced daily note arrives in pieces; how long to wait between looks, and how many looks at most. */
const MIRROR_NOTICE_MS = 5000;
const SETTLE_MS = 1000; const SETTLE_TRIES = 5;
const PLANNING_TICK_MS = 60000;
const CHECKBOX_PRESS_MS = 1000;
export default class Organized extends Plugin {
  settings: Settings = { ...DEFAULT_SETTINGS };
  repo!: Repository;
  service!: TaskService;
  safety!: DataSafety;
  context: Context | null = null;
  selectedTaskId: string | null = null;
  private shownNote: string | null = null;
  /** A day paged to on a phone: its note opens once the side panel is closed, since opening it sooner would close the panel mid-paging. */
  pendingDay: string | null = null;
  private readonly titleTimers = new Map<string, number>();
  private readonly structure = new Map<string, { before: Map<string, string | null>; unclear: Set<string>; timer: number }>();
  private lastNoteEditor: { editor: Editor; file: TFile } | null = null;
  revision = 0;
  readonly projectionListeners = new Set<() => void>();
  /** When the person last pressed a checkbox in a note. The change that follows may carry no user event (Live Preview), and this tells it from a note reloaded after a sync, which must not stop a timer. */
  private checkboxPressedAt = 0;
  /** The colour last seen on each project note. */
  private projectColors = new Map<string, string>();
  private pickerOpen = false;
  /** A todo that does not read as a complete one for a moment (its marker erased, its title cleared), or a blank one the person did not link in the picker; see `todoBefore`. */
  private halfTyped: { path: string; line: number; text: string; plain: boolean; marker?: string } | null = null;
  private settingsRaw: Record<string, unknown> = {};
  private saveTail: Promise<unknown> = Promise.resolve();
  private loaded = false;
  /** This device's role; see `device.ts`. Read once at load, changed from the settings. */
  role: Role = "main";
  private mirrorNoticeAt = 0;
  private unloaded = false;
  async onload(): Promise<void> {
    try {
      const adapter = this.app.vault.adapter; const crashPath = crashStatePath(this.manifest, this.app.vault.configDir);
      const decision = decideOnLoad(await readCrashState(adapter, crashPath), 5);
      await writeCrashState(adapter, crashPath, decision.next);
      if (decision.action === "trip-threshold") { notify("Organized is paused", "It detected repeated unsuccessful starts, so its features are off this launch. Disable/re-enable Organized after updating, or report the problem.", { duration: 0 }); return; }
      this.safety = new DataSafety(adapter, this.manifest.dir ?? `${this.app.vault.configDir}/plugins/${this.manifest.id}`, this.manifest.version, (title, detail) => { notify(title, detail, { duration: 12000 }); });
      await this.safety.prepare();
      this.role = loadRole(this.app);
      this.settingsRaw = object(await this.loadData()); const saved = object(this.settingsRaw.settings ?? this.settingsRaw); this.settings = settingsFrom(saved);
      this.reconcileInstall(Object.keys(this.settingsRaw).length === 0, saved);
      // Disabled while the awaits above were pending: onunload already ran, so registering now would leak handlers and timers into a dead plugin.
      if (this.unloaded) return;
      this.repo = new Repository(this.app, () => this.settings, () => this.activeEditor());
      this.repo.onSkipped = (copies, broken) => this.reportSkipped(copies, broken);
      this.service = new TaskService(this.repo, () => this.refresh(), (message, heading, confirmLabel) => this.confirm(message, heading, confirmLabel));
      this.registerView(VIEW_TYPE, leaf => new OrganizedInspectorView(leaf, this));
      this.addSettingTab(new OrganizedSettingsTab(this.app, this));
      this.addRibbonIcon(PLUGIN_ICON, "Open Organized", () => { void this.openInspector().catch(report); });
      this.addCommand({ id: "open-inspector", icon: PLUGIN_ICON, name: "Open inspector", callback: () => { void this.openInspector().catch(report); } });
      this.addCommand({ id: "attach-task", icon: "list-plus", name: "Attach/create task (or repair missing link)", editorCallback: (editor, view) => { if (view.file) void this.pickTask(editor, view.file).catch(report); } });
      this.addCommand({ id: "duplicate-task", icon: "copy-plus", name: "Duplicate as new task", editorCallback: (editor, view) => { if (view.file) void this.pickTask(editor, view.file, true).catch(report); } });
      this.addCommand({ id: "convert-todos", icon: "copy-check", name: "Convert unchecked todos to tasks", editorCallback: (_editor, view) => { if (view.file) void this.convertTodos(view.file).catch(report); } });
      this.addCommand({ id: "unlink-note-tasks", icon: "unlink", name: "Convert tasks in this note back to todos", editorCallback: (_editor, view) => { if (view.file) void this.run(() => this.service.unlinkTasks([view.file!], "this note")).catch(report); } });
      this.addCommand({ id: "unlink-task", icon: "undo-2", name: "Convert this task back to a regular todo", editorCallback: (editor, view) => { if (view.file) void this.convertToTodo(editor, view.file).catch(report); } });
      this.addCommand({ id: "add-subtask", icon: "corner-down-right", name: "Add subtask", editorCallback: (editor, view) => { if (view.file) void this.addSubtask(editor, view.file).catch(report); } });
      this.addCommand({ id: "repair", icon: "wrench", name: "Repair tasks and notes…", callback: () => { new RepairPicker(this.app, this.repairs()).open(); } });
      this.addCommand({ id: "add-recurring-today", icon: "repeat", name: "Add missing recurring and scheduled tasks to this daily note", callback: () => { void this.addMissingRecurring(); } });
      this.addCommand({ id: "carry-left-behind", icon: "forward", name: "Carry left-behind tasks to today", callback: () => { void this.carryLeftBehind(); } });
      this.addCommand({ id: "retire-tasks", icon: "archive", name: "Retire tasks…", callback: () => { this.retireTasks(); } });
      this.addCommand({ id: "show-onboarding", icon: "graduation-cap", name: "Show onboarding card", callback: () => { this.showOnboarding(false); } });
      this.addCommand({ id: "show-whats-new", icon: "sparkles", name: "Show what's new", callback: () => { this.showWhatsNew(); } });
      this.addCommand({ id: "undo", icon: "history", name: "Undo the last change shown in a notice", callback: () => { void this.service.undo().catch(report); } });
      this.addCommand({ id: "restore-settings", icon: "archive-restore", name: "Restore compatible settings backup (restart required)", callback: () => { void this.confirm("Queue the newest compatible settings backup for restoration on next restart? Task Markdown will not change.").then(yes => yes ? this.safety.queueCompatibleRestore() : undefined).catch(report); } });
      this.addCommand({ id: "schedule-task", icon: "alarm-clock", name: "Schedule task…", editorCallback: (editor, view) => { const context = view.file ? this.current(editor, view.file) : null; if (context?.line.id) void this.repo.read(context.line.id).then(task => this.pickSchedule(task, context)).catch(report); } });
      this.addCommand({ id: "clear-schedule", icon: "alarm-clock-off", name: "Clear schedule", editorCallback: (editor, view) => { const id = view.file ? this.current(editor, view.file)?.line.id : undefined; if (id) void this.run(() => this.service.unschedule(id)).catch(report); } });
      this.addCommand({ id: "edit-marker", icon: "pencil", name: "Edit checkbox marker", editorCallback: editor => { this.editMarker(editor); } });
      this.registerEditorExtension(editorExtension(this));
      this.registerMarkdownPostProcessor((el, ctx) => reading(this, el, ctx));
      this.registerEvent(this.app.workspace.on("editor-change", () => this.followCursor()));
      this.registerEvent(this.app.workspace.on("active-leaf-change", () => { this.followCursor(); void this.openPendingDay().catch(report); }));
      this.registerEvent(this.app.workspace.on("layout-change", () => { void this.openPendingDay().catch(report); }));
      this.loaded = true;
      this.app.workspace.onLayoutReady(() => {
        if (!this.loaded) return;
        // Registration happens AFTER Obsidian's initial existing-file create events.
        this.registerEvent(this.app.vault.on("create", file => { if (file instanceof TFile) { void this.repo.track(file); if (this.role === "main") void this.fillNew(file); else this.explainNoFill(file); } }));
        this.registerEvent(this.app.vault.on("modify", file => { if (file instanceof TFile) {
          void this.repo.track(file); const id = this.selectedTaskId; const typing = this.activeEditor()?.file.path === file.path && !file.path.startsWith(`${this.settings.taskFolder}/`); const wasReference = this.service.hasReference(id, file.path);
          void this.repo.noteChanged(file).then(() => {
            if (file.path.startsWith(`${this.settings.taskFolder}/`) || this.service.daily.date(file.path) === localDate() || wasReference || this.service.hasReference(id, file.path)) this.refreshSoon(!typing);
          }).catch(report);
        } }));
        this.registerEvent(this.app.vault.on("rename", (file, oldPath) => { if (file instanceof TFile) { this.repo.moved(oldPath, file); this.refreshSoon(); if (this.safety.writable && this.repo.convertedTo(oldPath).length) void this.runQuiet(() => this.service.followRename(oldPath, file.path)); if (this.safety.writable && this.repo.isProjectNote(file)) { this.remapKnownProjects([{ from: oldPath, to: file.path }]); void this.runQuiet(() => this.service.followProjectRename(oldPath, file.path)); } } }));
        // The colour is read from the metadata cache, which updates a moment after the note is written.
        // Typing in a project note changes none of that, so the todos in open notes are redrawn only for a new colour.
        this.registerEvent(this.app.metadataCache.on("changed", file => {
          if (!this.repo.isProjectNote(file)) return;
          const color = this.repo.projectColor(file.path) ?? ""; const recolored = this.projectColors.get(file.path) !== color; this.projectColors.set(file.path, color); this.refreshSoon(recolored);
        }));
        for (const project of this.repo.projectNotes()) this.projectColors.set(project, this.repo.projectColor(project) ?? "");
        this.registerEvent(this.app.vault.on("delete", file => { this.repo.forgetPath(file.path); this.refreshSoon(); }));
        // A moment after the layout is ready (immediately so when the plugin is switched on in a running session): the settings window that switched it on may still be closing.
        this.registerInterval(window.setTimeout(() => { void this.maybeShowStartupCard().catch(report); }, FIRST_RUN_DELAY_MS));
        void this.runQuiet(async () => { await this.repo.reindex(); await this.migrateProjects(); await this.markProjectNotes(); await this.migrateTaskNotes(); await this.migrateTaskNoteNames(); await this.nestSubtasks(); });
        this.registerEvent(this.app.workspace.on("file-open", file => { this.followCursor(); if (file && this.role === "main") void this.run(() => this.service.reconcile(file)); if (file) void this.warnDuplicates(file); }));
      });
      this.loaded = true;
      // Planned blocks start and end tasks only while the setting is on; the check catches up on start and when the app comes back to the foreground.
      this.app.workspace.onLayoutReady(() => {
        if (!this.loaded) return;
        this.planningTick(); this.registerInterval(window.setInterval(() => this.planningTick(), PLANNING_TICK_MS));
        // The document of the notes, not the one in focus: switched on from the settings, that is the settings' own (Obsidian 1.16), which goes away when they close.
        const main = this.app.workspace.containerEl.doc;
        this.registerDomEvent(main, "visibilitychange", () => { if (!main.hidden) { this.planningTick(); this.newDay(); this.refreshAfterMidnight(); } });
        const watchPresses = (doc: Document) => this.registerDomEvent(doc, "pointerdown", event => { if ((event.target as Partial<Element> | null)?.matches?.("input.task-list-item-checkbox")) this.checkboxPressedAt = Date.now(); }, true);
        const docs = new Set([main]); this.app.workspace.iterateAllLeaves(leaf => { docs.add(leaf.view.containerEl.doc); }); for (const doc of docs) watchPresses(doc);
        this.registerEvent(this.app.workspace.on("window-open", popout => { watchPresses(popout.doc); }));
      });
      this.registerInterval(window.setTimeout(() => { void writeCrashState(adapter, crashPath, DEFAULT_CRASH_STATE); }, 30000));
    } catch (error) { report(error); throw error; }
  }
  onunload(): void {
    this.loaded = false; this.unloaded = true; for (const timer of this.titleTimers.values()) window.clearTimeout(timer); this.titleTimers.clear(); for (const { timer } of this.structure.values()) window.clearTimeout(timer); this.structure.clear(); if (this.refreshTimer !== null) window.clearTimeout(this.refreshTimer); this.refreshTimer = null;
    void writeCrashState(this.app.vault.adapter, crashStatePath(this.manifest, this.app.vault.configDir), DEFAULT_CRASH_STATE);
  }
  /** Starts the timers of tasks whose planned block has begun and stops the ones whose planned time is over. Does nothing unless the person switched it on. Also called right after a block is added, changed or removed, so a block that is already under way does not wait for the minute check. */
  planningTick(): void {
    if (this.unloaded || !this.loaded || !this.safety.writable || this.role === "mirror" || !this.settings.startAtPlannedTime) return;
    void this.run(async () => {
      const ended = await this.service.applyPlanning();
      if (ended.length) notify("Planned time is over", ended.length === 1 ? `The timer of “${ended[0]}” stopped at the end of the block. Start it again if you need longer.` : `The timers of ${ended.length} tasks stopped at the end of the block: ${ended.map(title => `“${title}”`).join(", ")}. Start one again if you need longer.`, { duration: 10000 });
    });
  }
  assertWritable(): void { if (!this.safety.writable) throw new Error("Writes paused to protect newer/unreadable settings. Restore a compatible backup or update Organized."); }
  /** Like `assertWritable`, and a mirror device may not change anything either. */
  assertEditable(): void { this.assertWritable(); if (this.role === "mirror") throw new MirrorError(); }
  async run(action: () => Promise<unknown>): Promise<void> {
    try {
      this.assertEditable();
      // Forgotten in turn with the write it belongs to: cleared after this action's place in the queue, it could be the next action's.
      await this.repo.serial(async () => { try { await action(); } finally { this.repo.ownText = null; } });
    } catch (error) {
      // Typing in a note on a mirror would repeat the notice for every change.
      if (error instanceof MirrorError) { if (Date.now() - this.mirrorNoticeAt > MIRROR_NOTICE_MS) { this.mirrorNoticeAt = Date.now(); report(error); } } else report(error);
    }
  }
  /** For background work (migrations, following a rename): nothing at all on a mirror, instead of a notice nobody asked for. */
  runQuiet(action: () => Promise<unknown>): Promise<void> { return this.role === "mirror" ? Promise.resolve() : this.run(action); }
  saveSettings(refresh = true): void {
    this.saveTail = this.saveTail.then(async () => {
      this.assertWritable(); await this.saveData({ ...this.settingsRaw, schemaVersion: 1, writerVersion: this.manifest.version, settings: { ...object(this.settingsRaw.settings), ...this.settings } }); if (refresh) this.refresh();
    }).catch(report);
  }
  /** Whether the Day view's task list is folded away; kept so a long list stays out of the way. */
  /**
   * Decides, once per load, who is new: no saved data at all is a fresh install (told nothing old; the onboarding card is owed), data written before What's new existed means someone
   * who updated (never pushed the tour; they get the catch-up note). Only the saved settings are looked at, nothing in the vault.
   */
  private reconcileInstall(fresh: boolean, saved: Record<string, unknown>): void {
    if (fresh) this.settings.lastSeenVersion = this.manifest.version;
    else if (!("lastSeenVersion" in saved)) this.settings.onboardingSeen = true;
  }
  /** The one card to show now: the onboarding tour while it is owed (fresh installs), otherwise What's new for a release this device has not been told about. Never both, and nothing while writes are paused. Nothing waits for a restart: if this code is running, the new version is the one that is loaded. */
  async maybeShowStartupCard(): Promise<void> {
    if (this.unloaded || !this.loaded || !this.safety.writable) return;
    if (!this.settings.onboardingSeen) { this.showOnboarding(true); return; }
    if (!this.settings.showWhatsNew) return;
    const current = this.manifest.version; const notes = notesToShow(this.settings.lastSeenVersion, current); if (!notes.length) return;
    // Recorded before it opens, so it cannot come back even if the app closes while it is open.
    this.settings.lastSeenVersion = current; this.saveSettings(false); await this.saveTail;
    this.openWhatsNew(notes);
  }
  showOnboarding(remember: boolean): void {
    new OnboardingModal(this.app, () => { if (remember && !this.settings.onboardingSeen) { this.settings.onboardingSeen = true; this.settings.lastSeenVersion = this.manifest.version; this.saveSettings(false); } }).open();
  }
  /** Opens the note of this release again (what changed since the last stable one), whatever has been shown before. */
  showWhatsNew(): void {
    const notes = notesOfLine(this.manifest.version);
    if (!notes.length) { notify("No release notes", `There are none for ${this.manifest.version}.`); return; }
    this.openWhatsNew(notes);
  }
  private openWhatsNew(notes: ReleaseNote[]): void {
    new WhatsNewModal(this.app, notes, () => {
      this.settings.showWhatsNew = false; this.saveSettings(false);
      notify("Release notes are off", "You can turn them on again in the settings of Organized.");
    }).open();
  }
  /** Remembers a task panel card as folded or open; it holds for every task. */
  setTaskSectionCollapsed(name: string, collapsed: boolean): void { const rest = this.settings.collapsedTaskSections.filter(n => n !== name); this.settings.collapsedTaskSections = collapsed ? [...rest, name] : rest; this.saveSettings(false); }
  setDayTasksCollapsed(collapsed: boolean): void { this.settings.dayTasksCollapsed = collapsed; this.saveSettings(false); }
  /** Whether the Task tab's note list leaves out done tasks. */
  setHideDoneTasks(hide: boolean): void { this.settings.hideDoneTasks = hide; this.saveSettings(false); }
  /** Whether the Projects tab leaves out done and canceled tasks (on by default; the lists span all time). */
  setHideClosedProjects(hide: boolean): void { this.settings.hideClosedProjects = hide; this.saveSettings(false); }
  /** Collapsed task-tab headings persist until the user expands them again. */
  setHeadingCollapsed(notePath: string, key: string, collapsed: boolean): void {
    const keys = (this.settings.collapsedHeadings[notePath] ?? []).filter(k => k !== key); if (collapsed) keys.push(key);
    const next = { ...this.settings.collapsedHeadings }; if (keys.length) next[notePath] = keys; else delete next[notePath];
    this.settings.collapsedHeadings = next; this.saveSettings(false);
  }
  /** One-time move of already linked project notes into the project folder, announced with an Undo. */
  async migrateProjects(): Promise<void> {
    if (this.settings.projectsMigrated || !this.safety.writable) return;
    const result = await this.service.migrateProjects();
    this.settings.projectsMigrated = true; this.remapKnownProjects(result.moved);
    if (!result.moved.length && !result.skipped.length) return;
    const undo = () => { void this.run(async () => {
        const back = result.moved.map(m => ({ from: m.to, to: m.from })); const reverted = await this.service.moveProjects(back);
        this.remapKnownProjects(reverted.moved); if (reverted.skipped.length) notify("Some projects could not move back", reverted.skipped.join(", ")); else notify("Project notes moved back");
      }); };
    notify("Projects moved into the task folder", `${result.moved.length} project note${result.moved.length === 1 ? "" : "s"} moved to ${this.repo.projectFolder()}${result.skipped.length ? ` · ${result.skipped.length} skipped because the destination exists or the move failed: ${result.skipped.join(", ")}` : ""}.`, { duration: 15000, ...(result.moved.length ? { undo } : {}) });
  }
  /** One-time: project notes made before the marker or the start date existed get `organized_type: project` and `organized_start` (today), so the picker lists them and a project knows when it began. */
  async markProjectNotes(): Promise<void> {
    if (this.settings.projectStartsSet || !this.safety.writable) return;
    const updated = await this.service.markProjects(); this.settings.projectNotesMarked = true; this.settings.projectStartsSet = true; this.saveSettings(false);
    if (updated) notify("Project notes updated", `${updated} project note${updated === 1 ? "" : "s"} marked as project${updated === 1 ? "" : "s"} and given a start date (today).`, { duration: 12000 });
  }
  /** Opens the Retire window. Choices that remove something (properties, the task note itself) ask once more before anything is written. */
  retireTasks(): void {
    const s = this.settings;
    const defaults = normalizeRetire({ which: s.taskRetentionDays > 0 ? "closed" : "all", olderThanDays: s.taskRetentionDays || 7, lines: "plain", keep: s.retentionDetail, notes: "keep", yaml: "keep" });
    new RetireModal(this.app, defaults, () => this.service.scanRetire(), async options => {
      if (isDestructive(options) && !(await this.confirm(options.notes === "trash"
        ? "The selected task notes move to Obsidian's trash. You can restore them from there, but Undo will not be offered. Continue?"
        : "Organized's properties (status, dates, tracked time…) are removed from the selected task notes; Organized will no longer recognise them. Anything you want to keep must be chosen under \"Kept under the todo\". Continue?", "Retire tasks", "Retire"))) return;
      await this.run(() => this.service.retireTasks(options, (files, extra) => this.safety.writeBackup("retire", files, extra)));
    }).open();
  }
  /** One-time: rewrite task notes from the old layout in the new one, after saving their old text. Retries on the next start when anything failed. */
  async migrateTaskNotes(): Promise<void> {
    if (this.settings.taskNotesMigrated || !this.safety.writable) return;
    let result: Awaited<ReturnType<TaskService["migrateTaskBodies"]>>;
    try { result = await this.service.migrateTaskBodies(files => this.safety.writeBackup("task-notes", files)); }
    catch (error) { notify("Task notes not updated", `Nothing was changed: ${error instanceof Error ? error.message : String(error)}`, { duration: 12000 }); return; }
    if (!result.failed.length) { this.settings.taskNotesMigrated = true; this.saveSettings(false); }
    if (!result.changes.length && !result.failed.length) return;
    const count = result.changes.length;
    this.service.summarize(result.changes, "Task notes updated", `${count} task note${count === 1 ? "" : "s"} now keep the description as the note text. The old text is saved in the plugin folder (note-backups).${result.failed.length ? ` ${result.failed.length} could not be updated and will be retried next start.` : ""}`);
  }
  /** One-time (and on demand): name task notes that still carry their id after the title of their todo, after saving the plan. Tried once; the command runs it again. */
  async migrateTaskNoteNames(again = false): Promise<void> {
    if ((this.settings.taskNoteNamesMigrated && !again) || !this.safety.writable) return;
    let result: Awaited<ReturnType<TaskService["migrateTaskNames"]>>;
    try { result = await this.service.migrateTaskNames(extra => this.safety.writeBackup("task-names", [], extra)); }
    catch (error) { notify("Task notes not renamed", `Nothing was changed: ${error instanceof Error ? error.message : String(error)}`, { duration: 12000 }); return; }
    this.settings.taskNoteNamesMigrated = true; this.saveSettings(false);
    if (!result.renames.length && !result.failed.length) { if (again) notify("Nothing to rename", "Every task note already carries its title."); return; }
    const count = result.renames.length;
    this.service.summarize([], "Task notes renamed", `${count} task note${count === 1 ? "" : "s"} now carry the title of their todo. The planned names are saved in the plugin folder (note-backups). Update Organized on your other devices too: an older version looks for task notes by their id.${result.failed.length ? ` ${result.failed.length} could not be renamed and keep their id (${result.failed.join(", ")}); Rename task notes to their titles in the command Repair tasks and notes… tries again.` : ""}`, result.renames);
  }
  /** One-time (and on demand): indent todos under their parents where a parent's subtask list says so but the lines are not nested yet, after saving the old text of every note it changes. */
  async nestSubtasks(again = false): Promise<void> {
    if ((this.settings.subtaskNestingMigrated && this.settings.subtaskIndentMigrated && !again) || !this.safety.writable) return;
    let result: Awaited<ReturnType<TaskService["nestSubtaskLines"]>>;
    try { result = await this.service.nestSubtaskLines(files => this.safety.writeBackup("subtask-indent", files)); }
    catch (error) { notify("Subtasks not indented", `Nothing was changed: ${error instanceof Error ? error.message : String(error)}`, { duration: 12000 }); return; }
    if (!result.failed.length) { this.settings.subtaskNestingMigrated = true; this.settings.subtaskIndentMigrated = true; this.saveSettings(false); }
    if (!result.changes.length && !result.failed.length) { if (again) notify("Nothing to indent", "Every subtask is already indented under its parent."); return; }
    const notes = new Set(result.changes.map(c => c.file.path)).size;
    this.service.summarize(result.changes, "Subtasks indented", `${notes} note${notes === 1 ? "" : "s"} updated: subtasks now sit under their parents. The old text is saved in the plugin folder (note-backups).${result.failed.length ? ` ${result.failed.length} could not be updated and will be retried next start.` : ""}`);
  }
  /** Everything the repair command offers; the repairs of one note only while a note is open. */
  private repairs(): Repair[] {
    const file = this.app.workspace.getActiveFile();
    const here: Repair[] = file?.extension === "md" ? [
      { title: "Repair subtask links in this note", text: "After the note was edited where Organized was not running", run: () => this.run(() => this.service.repairSubtasks(file)) },
      { title: "Remove duplicate recurring lines in this note", text: "After two devices filled the same daily note", run: () => this.removeDuplicates(file) },
    ] : [];
    return [...here,
      { title: "Rebuild project notes from their tasks", text: "After a sync muddled project notes; asks first", run: () => this.rebuildProjects() },
      { title: "Indent subtasks under their parents", text: "In every note where a subtask is not below its parent", run: () => this.run(() => this.nestSubtasks(true)) },
      { title: "Rename task notes to their titles", text: "For task notes still named after an id", run: () => this.run(() => this.migrateTaskNoteNames(true)) },
    ];
  }
  /** On demand: write project notes afresh from the tasks linked to them, for notes a sync has muddled. */
  async rebuildProjects(): Promise<void> {
    if (!this.safety.writable) { notify("Project notes not rebuilt", "Organized is read-only right now."); return; }
    if (!(await this.confirm("The note of every linked project is rebuilt from its tasks: each task once, under its status. A missing note is created when the project has an open task. Color, budgets and your own text stay. Tasks are not changed, except that a project link spelled differently from its note is corrected. Let your sync finish first, and run this on one device only.", "Rebuild project notes", "Rebuild"))) return;
    await this.run(async () => {
      const { changes, rebuilt, created, failed, unlinked } = await this.service.rebuildProjects(files => this.safety.writeBackup("project-notes", files));
      this.rememberProjects(created);
      const left = `${failed.length ? ` Left as they were: ${failed.join(", ")}.` : ""}${unlinked.length ? ` No task links to: ${unlinked.join(", ")}. Link one with [j] to include such a project.` : ""}`;
      if (!changes.length && !created.length && !failed.length) { notify("Nothing to rebuild", `Every linked project note already matches its tasks.${left}`, left ? { duration: 12000 } : {}); return; }
      this.service.summarize(changes, rebuilt ? "Project notes rebuilt" : "Project notes checked", `${rebuilt} project note${rebuilt === 1 ? "" : "s"} rebuilt${created.length ? ` (${created.length} newly created)` : ""}.${rebuilt > created.length ? " The old text is saved in the plugin folder (note-backups)." : ""}${left}`);
    });
  }
  private remapKnownProjects(moved: { from: string; to: string }[]): void {
    const target = new Map(moved.map(m => [m.from, m.to]));
    this.settings.knownProjects = [...new Set(this.settings.knownProjects.map(p => target.get(p) ?? p))]; this.saveSettings(false);
    // The Projects tab keeps showing a project it was filtered to under its new name.
    this.eachView(view => { view.selectedProject = target.get(view.selectedProject) ?? view.selectedProject; });
  }
  /** Remembers project notes so they stay listed after their last task is deleted. */
  rememberProjects(projects: string[]): void {
    const added = projects.filter(p => !this.settings.knownProjects.includes(p)); if (!added.length) return;
    this.settings.knownProjects = [...this.settings.knownProjects, ...new Set(added)]; this.saveSettings(false);
  }
  activeEditor(): { editor: Editor; file: TFile } | null {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView); return view?.file && view.getMode() === "source" ? { editor: view.editor, file: view.file } : null;
  }
  /** The note last used in the main area, even when the side panel has focus or the note was opened before any editor event. */
  private recentEditor(): { editor: Editor; file: TFile } | null {
    const view = this.app.workspace.getMostRecentLeaf()?.view;
    return view instanceof MarkdownView && view.file ? { editor: view.editor, file: view.file } : null;
  }
  taskSourceEditor(): { editor: Editor; file: TFile } | null {
    const current = this.activeEditor() ?? this.recentEditor(); if (current) this.lastNoteEditor = current;
    if (this.lastNoteEditor && !this.repo.file(this.lastNoteEditor.file.path)) this.lastNoteEditor = null;
    return this.lastNoteEditor;
  }
  private told = new Set<string>();
  /** The day whose note "Add missing recurring and scheduled tasks" is creating and filling, so the no-fill notice stays quiet for it. */
  private catchingUp: string | null = null;
  /** A notice that is shown once per distinct text in a session. */
  private tellOnce(title: string, detail: string): void { if (this.told.has(detail)) return; this.told.add(detail); notify(title, detail, { duration: 12000 }); }
  /** Task notes the list leaves out would otherwise just stop repeating without a word. */
  private reportSkipped(copies: string[], broken: string[]): void {
    const parts = [copies.length ? `share a task id with another note (${copies.join(", ")}): delete or change the id of one` : "", broken.length ? `cannot be read as tasks (${broken.join(", ")}): check their properties` : ""].filter(Boolean);
    this.tellOnce("Some task notes are left out", `They ${parts.join("; and ")}. Until then those tasks are not listed and do not repeat.`);
  }
  /** A secondary or mirror device does not fill new daily notes; say so, once per note, so a day without its recurring or scheduled tasks is not a mystery. */
  private explainNoFill(file: TFile): void {
    const date = this.service.daily.date(file.path); if (!date || date < localDate() || date === this.catchingUp) return;
    this.tellOnce("Daily note not filled here", `This device is ${this.role === "mirror" ? "a mirror" : "secondary"}, so it did not add recurring or scheduled tasks to ${file.path}. Let your main device add them and sync, or run "Add missing recurring and scheduled tasks to this daily note".`);
  }
  /** Tells, without changing anything, when a daily note holds the same recurring line twice. */
  private async warnDuplicates(file: TFile): Promise<void> {
    try {
      if (!this.service.daily.date(file.path)) return;
      const extra = duplicateRepeats(parseTasks(await this.repo.readText(file))).length;
      if (extra) this.tellOnce("Duplicate recurring lines", `${file.path} has ${extra} duplicate recurring line${extra === 1 ? "" : "s"} (two devices filled it). Run "Repair tasks and notes…" in that note and choose "Remove duplicate recurring lines".`);
    } catch { /* The note went away; nothing to say. */ }
  }
  private async removeDuplicates(file: TFile): Promise<void> {
    await this.run(async () => { if (!(await this.service.removeDuplicateRepeats(file))) notify("Nothing to clean up", "No duplicate recurring lines in this note."); });
  }
  /** The recurring tasks that belong on the open daily note (today's when another note is open) and are missing from it. */
  private async addMissingRecurring(): Promise<void> {
    const open = this.app.workspace.getActiveFile(); const opened = open ? this.service.daily.date(open.path) : null;
    const date = opened && opened >= localDate() ? opened : localDate();
    // The note this command creates is not "left unfilled": it is being filled right now.
    this.catchingUp = date;
    try { await this.run(async () => {
      const added = await this.service.catchUp(date);
      if (added.length) notify(`Added ${added.length} task${added.length === 1 ? "" : "s"} to ${date}`, `${added.join(", ")}.`); else notify("Nothing to add", `Nothing was missing from ${date}.`);
    }); } finally { this.catchingUp = null; }
  }
  /** The safety net for the daily carry-forward: unfinished tasks left in earlier daily notes come to today (see `TaskService.carryLeftBehind`). Only the main device writes daily notes. */
  private async carryLeftBehind(): Promise<void> {
    if (this.role !== "main") { notify("Run this on the main device", "Carrying tasks to today writes the daily note."); return; }
    await this.run(async () => {
      const { moved, skipped } = await this.service.carryLeftBehind();
      if (!moved.length) notify("Nothing was moved", skipped.length ? `Not moved: ${skipped.join("; ")}.` : "No unfinished task was left behind in earlier daily notes.", skipped.length ? { duration: 12000 } : {});
    });
  }
  private paintedDay = localDate();
  /** A panel left hidden past midnight still shows yesterday as today (calendar highlight, "today" budgets); repaint it when the app comes back to the foreground on a new day. */
  private refreshAfterMidnight(): void { const today = localDate(); if (today === this.paintedDay) return; this.paintedDay = today; this.refresh(); }
  /** Phone or desktop left open past midnight: the day's carry-forward would otherwise wait for the next note to be opened. */
  private newDay(): void {
    const file = this.app.workspace.getActiveFile();
    if (!this.unloaded && file && this.role === "main" && this.service.daily.date(file.path) === localDate()) void this.run(() => this.service.reconcile(file));
  }
  /** Fills a new daily note with its recurring tasks. The wait for the note to settle happens before the write queue is taken, so it never holds up other changes. */
  private async fillNew(file: TFile): Promise<void> {
    if (this.service.daily.date(file.path)) await this.settle(file);
    await this.run(() => this.service.onDailyCreated(file));
  }
  /** Waits until a new daily note stops changing, so the repeat lines are not written into the empty file a sync is about to fill, or over its text. */
  private async settle(file: TFile): Promise<void> {
    try {
      let last = await this.repo.readText(file);
      for (let i = 0; i < SETTLE_TRIES; i++) {
        await new Promise<void>(done => { window.setTimeout(done, SETTLE_MS); });
        const now = await this.repo.readText(file); if (now === last) return; last = now;
      }
    } catch { /* The note went away; filling it then fails and is reported as before. */ }
  }
  async taskLines(file: TFile): Promise<TaskLine[]> { return parseTasks(await this.repo.readText(file)); }
  current(editor: Editor, file: TFile): Context | null {
    const line = parseTasks(editor.getValue()).find(t => t.line === editor.getCursor().line);
    return line ? { file, line } : null;
  }
  private async openPendingDay(): Promise<void> {
    const day = this.pendingDay; if (!day || !Platform.isMobile || !this.app.workspace.rightSplit.collapsed) return;
    this.pendingDay = null; const file = this.repo.file(this.service.daily.path(day));
    if (file && this.app.workspace.getActiveFile()?.path !== file.path) await this.app.workspace.getLeaf(false).openFile(file);
  }
  followCursor(): void {
    // The task list shows the note in the main area, so switching notes must repaint it even when no task is selected on either side.
    const note = this.taskSourceEditor()?.file.path ?? null; const noteChanged = note !== this.shownNote; this.shownNote = note;
    // The calendar follows the daily note in view, so the day view never shows yesterday beside today's note.
    const day = noteChanged && note ? this.service.daily.date(note) : null;
    if (day) this.eachView(view => view.showDate(day));
    const active = this.activeEditor();
    // Focusing the inspector is not leaving the selected task. Only an actual
    // Markdown editor cursor change can replace its context.
    if (!active) { if (noteChanged) this.eachView(view => { void view.render().catch(report); }); return; }
    const next = this.current(active.editor, active.file);
    const changed = (next?.line.id ?? null) !== (this.context?.line.id ?? null);
    this.context = next;
    if (changed) this.selectedTaskId = next?.line.id ?? null;
    if (changed || noteChanged) this.eachView(view => {
      if (changed) { view.origin = "Editor cursor"; view.module = ""; view.editingModule = ""; view.editingTitle = false; }
      void view.render().catch(report);
    });
  }
  eachView(callback: (view: OrganizedInspectorView) => void): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof OrganizedInspectorView) callback(leaf.view);
  }
  private refreshTimer: number | null = null;
  /** Autosaves of the note being typed in arrive every second or two; the panel is redrawn for them at most about twice a second, not once per save. */
  private refreshEditorsToo = false;
  /** `editors` false: only the panel is redrawn. The autosave of the note being typed in changes no task, and rebuilding the todos' property widgets under the cursor (they come back empty, then fill in) makes the note jump. */
  refreshSoon(editors = true): void {
    this.refreshEditorsToo ||= editors;
    if (this.refreshTimer !== null) return;
    this.refreshTimer = window.setTimeout(() => { this.refreshTimer = null; const withEditors = this.refreshEditorsToo; this.refreshEditorsToo = false; if (this.loaded) this.refresh(withEditors); }, 400);
  }
  refresh(editors = true): void {
    if (editors) this.revision++;
    for (const listener of this.projectionListeners) listener();
    this.eachView(view => { void view.render().catch(report); });
    // Every open note, not just the focused one: the settings dialog has focus when a display option is switched.
    if (editors) for (const cm of this.editorViews()) refreshEditor(cm);
  }
  private editorViews(): Set<EditorView> {
    // One isolated bridge: Obsidian intentionally omits CM6 from Editor's
    // public type. Unknown first also keeps type-blind review lint honest.
    const views = new Set<EditorView>(); const editors: unknown[] = [this.activeEditor()?.editor];
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) if (leaf.view instanceof MarkdownView) editors.push(leaf.view.editor);
    for (const editor of editors) { const cm = (editor as { cm?: EditorView } | undefined)?.cm; if (cm) views.add(cm); }
    return views;
  }
  async openInspector(tab?: "Task", module = ""): Promise<void> {
    const active = this.activeEditor(); if (active) this.lastNoteEditor = active;
    let leaf: WorkspaceLeaf | null = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] ?? null;
    if (!leaf) { leaf = this.app.workspace.getRightLeaf(false); if (!leaf) throw new Error("Cannot open the sidebar; try opening a workspace pane first."); await leaf.setViewState({ type: VIEW_TYPE, active: true }); }
    await this.app.workspace.revealLeaf(leaf);
    if (leaf.view instanceof OrganizedInspectorView) { if (tab) leaf.view.tab = tab; leaf.view.module = module; if (module) leaf.view.editingModule = module; await leaf.view.render(); }
  }
  confirm(message: string, heading = "Confirm task action", confirmLabel = "Confirm"): Promise<boolean> { return new Promise(resolve => new ConfirmModal(this.app, message, resolve, heading, confirmLabel).open()); }
  async deleteTask(id: string): Promise<void> {
    let removed = false;
    await this.run(async () => {
      removed = await this.service.deleteTask(id, () => this.forgetTask(id));
    });
    if (!removed) return;
    this.eachView(view => { view.tab = "Projects"; view.module = ""; view.editingModule = ""; view.editingTitle = false; });
    this.refresh();
  }
  /** The panel lets go of a task that is about to go away. */
  private forgetTask(id: string): void {
    if (this.selectedTaskId === id) this.selectedTaskId = null;
    if (this.context?.line.id === id) this.context = null;
  }
  private async convertToTodo(editor: Editor, file: TFile): Promise<void> {
    const line = this.current(editor, file)?.line; const id = line?.id; if (!id) throw new Error("Put the cursor on a todo that is linked to a task.");
    // A title typed a moment ago is in the todo already; renaming the task as well would only fail once the task is gone.
    window.clearTimeout(this.titleTimers.get(id)); const renaming = this.titleTimers.delete(id); let converted = false;
    await this.run(async () => {
      converted = await this.service.convertToTodo(id, line.title, file, () => this.forgetTask(id));
      if (converted) this.eachView(view => { view.module = ""; view.editingModule = ""; view.editingTitle = false; });
    });
    if (renaming && !converted) await this.syncEditedTitle(file, id);
    this.refresh();
  }
  async pickTask(editor: Editor, file: TFile, duplicate = false, allowTodo = false): Promise<void> {
    this.assertEditable(); const context = this.current(editor, file); if (!context) throw new Error("Place the cursor on a Markdown task-list item.");
    if (context.line.id && !duplicate && await this.repo.exists(context.line.id)) throw new Error("Task already linked. Use duplicate as new task for a fresh identity.");
    const captured = editor.getValue(); const selection = editor.listSelections(); this.lastNoteEditor = { editor, file };
    this.pickerOpen = true;
    // A failed read must not leave editor handling disabled for good.
    // Finished tasks are history: offering them would bury a chore you repeat under every time you did it. Creating a new task stays one choice away.
    const tasks = duplicate ? [] : (await this.repo.list().catch((error: unknown) => { this.pickerOpen = false; throw error; })).filter(task => task.status === "open" || task.status === "in_progress");
    const picker = new TaskPicker(this.app, tasks, async choice => {
      if (isKeepAsTodo(choice)) return;
      await this.run(async () => {
        if (this.taskSourceEditor()?.editor !== editor || editor.getValue() !== captured || JSON.stringify(editor.listSelections()) !== JSON.stringify(selection)) throw new Error("Editor changed while the picker was open. Line preserved; invoke attach/create to retry.");
        let task = typeof choice === "string" ? await this.repo.create(choice) : choice;
        // A task created for a todo nested under a linked todo belongs to the same projects as its parent.
        // One created in a project note belongs to that project.
        const parent = typeof choice === "string" ? parseTasks(captured).find(t => t.line === context.line.parent)?.id : undefined;
        const projects = [...new Set([...(typeof choice === "string" && (this.repo.isProjectNote(file) || file.path.startsWith(`${this.repo.projectFolder()}/`)) ? [file.path] : []), ...(parent ? (await this.repo.read(parent)).projects : [])])];
        if (projects.length) { task = await this.repo.update(task.id, t => ({ ...t, projects })); this.rememberProjects(projects); }
        await this.service.attach(context, task, duplicate || !!context.line.id);
      });
    }, context.line.title, allowTodo);
    const close = picker.onClose.bind(picker);
    // Closed without linking, the todo stays plain and is not asked about again. One that is linked reads differently, so this does not apply to it.
    picker.onClose = () => { close(); this.pickerOpen = false; this.halfTyped = { path: file.path, line: context.line.line, text: captured.split("\n")[context.line.line], plain: true }; };
    picker.open();
  }
  /** Editing a linked todo's text in a note renames the task once typing pauses, so the panel and every other occurrence follow. */
  private watchEditedTitle(update: ViewUpdate): void {
    const events = update.transactions.map(t => t.annotation(Transaction.userEvent));
    if (events.every(event => event?.startsWith("input.organized"))) return;
    const active = this.activeEditor(); if (!active || active.editor.getValue() !== update.state.doc.toString()) return;
    const cursor = active.editor.getCursor().line;
    const now = parseTasks(update.state.doc.toString()).find(t => t.line === cursor); const before = parseTasks(update.startState.doc.toString()).find(t => t.line === cursor);
    if (!now?.id || before?.id !== now.id || before.title === now.title) return;
    const id = now.id; window.clearTimeout(this.titleTimers.get(id));
    this.titleTimers.set(id, window.setTimeout(() => { this.titleTimers.delete(id); void this.syncEditedTitle(active.file, id).catch(report); }, 800));
  }
  /** Indenting, outdenting or moving a linked todo changes whose subtask it is. The first change of a burst remembers how the note was nested; once typing pauses, the parents' lists are brought in step (nothing is written when the nesting did not change). */
  private watchStructure(update: ViewUpdate): void {
    if (update.transactions.every(t => t.annotation(Transaction.userEvent)?.startsWith("input.organized"))) return;
    const active = this.activeEditor(); if (!active || this.repo.isTaskRecord(active.file.path) || active.editor.getValue() !== update.state.doc.toString()) return;
    const key = active.file.path; const pending = this.structure.get(key); window.clearTimeout(pending?.timer);
    const start = update.startState.doc.toString(); const before = pending?.before ?? parentIds(start); const unclear = pending?.unclear ?? unclearIds(start);
    const timer = window.setTimeout(() => {
      this.structure.delete(key);
      void (async () => {
        const text = await this.repo.readText(active.file); const after = parentIds(text); const unsure = unclearIds(text);
        // A task on two lines has no clear parent here, so its link stays as it is (pasting a copy unlinked it); once one copy is gone, where it was is read from the link itself.
        for (const id of unsure) { before.delete(id); after.delete(id); }
        for (const id of unclear) if (!unsure.has(id)) before.set(id, (await this.repo.parentOf(id))?.id ?? null);
        if (sameNesting(before, after)) return;
        await this.run(() => this.service.syncSubtasks(before, after));
      })().catch(report);
    }, 800);
    this.structure.set(key, { before, unclear, timer });
  }
  /** Adds an empty todo one level in under the todo at the cursor (after everything already nested under it) and asks which task it is. */
  /** Puts the caret on the marker of the todo line it is on (`[ ]` -> the space selected), so the next letter typed replaces it exactly as if the person had clicked into the checkbox. Bind a key to it in Obsidian's Hotkeys settings. */
  editMarker(editor: Editor): void {
    // The whole note is parsed: on its own, an indented subtask line reads as a code block.
    const line = editor.getCursor().line; const task = parseTasks(editor.getValue()).find(t => t.line === line);
    if (!task) { notify("No todo here", "Put the cursor on a todo line (- [ ] ...) first."); return; }
    editor.setSelection({ line, ch: task.prefix.length }, { line, ch: task.prefix.length + 1 });
  }
  async addSubtask(editor: Editor, file: TFile): Promise<void> {
    const context = this.current(editor, file); if (!context?.line.id) throw new Error("Put the cursor on a linked todo to add a subtask under it.");
    const lines = editor.getValue().split("\n"); const indent = (line: string) => /^\s*/.exec(line)![0].replace(/\t/g, "    ").length; const own = indent(context.line.raw);
    let end = context.line.line + 1; while (end < lines.length && lines[end].trim() && indent(lines[end]) > own) end++;
    const at = { line: end - 1, ch: lines[end - 1].replace(/\r$/, "").length };
    const child = `${/^\s*/.exec(context.line.raw)![0]}${await this.repo.indentUnit()}- [ ] `;
    editor.replaceRange(`\n${child}`, at); editor.setCursor({ line: end, ch: child.length });
    await this.pickTask(editor, file, false, true);
  }
  private async syncEditedTitle(file: TFile, id: string): Promise<void> {
    const lines = parseTasks(await this.repo.readText(file)).filter(t => t.id === id); if (lines.length !== 1 || !lines[0].title) return;
    // A title that itself ends like planned times (`Call · 10:00–11:00`) reads as title and times; it is still the same title.
    const title = lines[0].title; const task = await this.repo.read(id); if (task.title === title || task.title === `${title} · ${lines[0].times}`) return;
    await this.run(() => this.service.title(id, title));
  }
  /** A running timer stops when its `[/]` line is removed or its marker is changed, wherever the cursor is and even while another action runs (the stop queues behind it). Only the person's own edits count: a note reloaded after a sync or rewritten by another plugin must not stop a timer. */
  private stopEditedTimers(update: ViewUpdate): void {
    const active = this.activeEditor(); if (!active || active.editor.getValue() !== update.state.doc.toString()) return;
    const after = new Map(parseTasks(update.state.doc.toString()).flatMap(t => t.id ? [[t.id, t.marker] as const] : []));
    // `[/]` retyped as `[B]` leaves the timer alone: it stops when blocking is confirmed in the dialog, and keeps running if the dialog is cancelled (the `[/]` comes back).
    const status = (marker: string | undefined): Status | null => marker === undefined || marker === " " ? "open" : marker === "x" || marker === "X" ? "completed" : marker === "-" ? "canceled" : null;
    for (const line of parseTasks(update.startState.doc.toString())) {
      const id = line.id; if (!id || line.marker !== "/") continue; const next = status(after.get(id)); if (next === null) continue;
      void this.run(async () => {
        // The task may have been stopped, finished or deleted since; then there is nothing to stop.
        const running = await this.repo.read(id).catch(() => null); if (!running?.time_tracking_started_at) return;
        await this.service.status(id, next); const task = await this.repo.read(id);
        notify("Timer stopped", `“${task.title}”: ${after.has(id) ? "its marker changed" : "its todo was removed"}. ${formatMinutes(Math.floor(task.time_tracked_seconds / 60))} tracked so far.`);
      }).catch(report);
    }
  }
  /** A paste that puts a task on one more line of the note is named at once: its status is refused until one copy is deleted. */
  private warnPastedCopies(update: ViewUpdate): void {
    const lines = (text: string) => { const found = new Map<string, TaskLine[]>(); for (const t of parseTasks(text)) if (t.id) found.set(t.id, [...(found.get(t.id) ?? []), t]); return found; };
    const before = lines(update.startState.doc.toString());
    for (const [id, copies] of lines(update.state.doc.toString())) if (copies.length > 1 && copies.length > (before.get(id)?.length ?? 0)) notify(`“${copies[0].title}” is now on ${copies.length} lines`, "Delete one copy in this note: the status cannot change while there is more than one. For a separate task, use \"Duplicate as new task\".", { duration: 10000 });
  }
  /** The zero-based line that `line` was before this edit, or -1 for a new line. */
  private lineBefore(update: ViewUpdate, line: number): number {
    const was = update.startState.doc.lineAt(update.changes.invertedDesc.mapPos(update.state.doc.line(line + 1).to, 1));
    return update.state.doc.lineAt(update.changes.mapPos(was.to, -1)).number - 1 === line ? was.number - 1 : -1;
  }
  /**
   * What the todo on `line` was before this edit, wherever its line stood: whether it was a plain todo (then it is not a new checkbox to ask about), the marker its text `shown`, and the marker it
   * had (`marker`), also when that was erased first or other characters stood in the brackets for a moment.
   */
  private todoBefore(update: ViewUpdate, path: string, line: number): { plain: boolean; shown?: string; marker?: string } {
    const { startState: { doc: before }, state: { doc: after } } = update; const was = this.lineBefore(update, line);
    const half = this.halfTyped; const known = half?.path === path && half.line < before.lines && before.line(half.line + 1).text === half.text ? half : null;
    // An edit on another line leaves it as it is, only perhaps further up or down.
    if (known && known.line !== was) this.halfTyped = { ...known, line: after.lineAt(update.changes.mapPos(before.line(known.line + 1).to, -1)).number - 1 };
    if (was < 0) return { plain: false };
    const own = known?.line === was ? known : null; const text = before.line(was + 1).text; const next = after.line(line + 1).text;
    const same = parseTasks(before.toString()).find(t => t.line === was); const now = parseTasks(after.toString()).find(t => t.line === line);
    const plain = own?.plain === true || (!!same && !same.id && !!same.title); const marker = same?.marker ?? own?.marker;
    if ((plain || marker !== undefined) && (now ? !now.title : /^\s*(?:[-+*]|\d+[.)]) \[/.test(next))) this.halfTyped = { path, line, text: next, plain, marker };
    return { plain, shown: /^\s*(?:[-+*]|\d+[.)]) \[(.)\]/.exec(text)?.[1], marker };
  }
  onEditorUpdate(update: ViewUpdate): void {
    if (update.selectionSet) this.followCursor();
    if (!update.docChanged) return;
    this.watchEditedTitle(update); this.watchStructure(update);
    // What the plugin itself just wrote is not the person's edit. Everything else is handled even while an action is running (its work queues behind that action): dropping it left a todo ticked in the note and the task unchanged.
    if (update.state.doc.toString() === this.repo.ownText) return;
    this.repo.ownText = null;
    if (this.pickerOpen) return;
    const events = update.transactions.map(t => t.annotation(Transaction.userEvent));
    if (events.some(event => event?.includes("paste"))) this.warnPastedCopies(update);
    if (events.some(event => event && ["paste", "drop", "undo", "redo"].some(ignored => event.includes(ignored)))) return;
    const user = events.some(event => event && !event.startsWith("input.organized"));
    // A checkbox pressed just now makes the change the person's own, for a timer only: a plain todo that is clicked stays a plain todo.
    const pressed = Date.now() - this.checkboxPressedAt < CHECKBOX_PRESS_MS;
    if (user || pressed) this.stopEditedTimers(update);
    const active = this.activeEditor(); if (!active || active.editor.getValue() !== update.state.doc.toString()) return;
    this.lastNoteEditor = active;
    // Ticking a checkbox in Live Preview replaces one marker character, often with no user event and without moving the cursor onto the line.
    if (this.tickedLinkedTask(update, active, user, pressed)) return;
    let touchedLines = 0; update.changes.iterChanges((_a, _b, from, to) => { touchedLines += update.state.doc.lineAt(to).number - update.state.doc.lineAt(from).number + 1; });
    if (touchedLines > 2) return;
    const was = this.todoBefore(update, active.file.path, active.editor.getCursor().line);
    const context = this.current(active.editor, active.file); if (!context) return;
    const old = parseTasks(update.startState.doc.toString()).find(t => t.line === context.line.line);
    let changes = 0; let exactBlankCheckboxInsertion = false;
    update.changes.iterChanges((from, to, _newFrom, _newTo, inserted) => {
      changes++;
      exactBlankCheckboxInsertion = update.startState.doc.sliceString(from, to).trim() === ""
        && /^\s*(?:[-+*]|\d+[.)]) \[ \] ?$/.test(inserted.toString());
    });
    // Some mobile toolbar actions dispatch a single blank checkbox without a CM userEvent annotation.
    // Accept only that exact one-line insertion; pasted blocks, undo/redo and bulk edits stay ignored.
    if (!user && !(changes === 1 && exactBlankCheckboxInsertion && !context.line.id && context.line.marker === " " && !context.line.title)) return;
    // Enter on a todo leaves a blank `- [ ] ` below it; the first character typed there asks as well, as if the checkbox had just been typed.
    const firstCharacter = !!old && !old.id && old.marker === " " && !old.title && !!context.line.title;
    if (!context.line.id && context.line.marker === " " && !was.plain && (!old || !/^\s*(?:[-+*]|\d+[.)]) \[ \]/.test(old.raw) || firstCharacter)) {
      queueMicrotask(() => { if (!this.pickerOpen) void this.pickTask(active.editor, active.file, false, true).catch(report); }); return;
    }
    // A marker typed in a plain todo is only that character: nothing but the picker or a command makes it a task.
    if (context.line.id && was.shown !== context.line.marker) queueMicrotask(() => { void this.trigger({ ...context, was: was.marker }).catch(report); });
  }
  /** Handles a one-character marker change on a linked task that the cursor-based path would miss: a checkbox clicked in Live Preview, which turns `[ ]` into `[x]` and any other marker into `[ ]`. Returns whether it did. */
  private tickedLinkedTask(update: ViewUpdate, active: { editor: Editor; file: TFile }, user: boolean, pressed: boolean): boolean {
    let count = 0; let at = -1; update.changes.iterChanges((from, to, _newFrom, _newTo, inserted) => { count++; at = to - from === 1 && inserted.length === 1 ? from : -1; });
    if (count !== 1 || at < 0) return false;
    const line = update.state.doc.lineAt(at).number - 1;
    const before = parseTasks(update.startState.doc.toString()).find(t => t.line === line); const after = parseTasks(update.state.doc.toString()).find(t => t.line === line);
    const done = (marker: string) => marker === "x" || marker === "X";
    if (!after?.id || before?.id !== after.id || before.marker === after.marker || !(done(after.marker) || after.marker === " ") || (done(before.marker) && done(after.marker))) return false;
    // A typed marker with the cursor on the line is handled by the trigger path.
    if (user && active.editor.getCursor().line === line) return false;
    const context = { file: active.file, line: after }; const id = after.id;
    queueMicrotask(() => { void this.run(async () => {
      // A running timer stops only on the person's own edit (see stopEditedTimers); a note reloaded after a sync looks the same as a click here.
      if (!user && !pressed && before.marker === "/" && (await this.repo.read(id)).time_tracking_started_at) return;
      await this.service.status(id, done(after.marker) ? "completed" : "open", context);
    }); });
    return true;
  }
  async trigger(context: Context): Promise<void> {
    const marker = context.line.marker; const id = context.line.id; if (!id) return;
    this.assertEditable(); this.context = context; this.selectedTaskId = id;
    if (marker === "<") await this.pickSchedule(await this.repo.read(id), context, true);
    else if (marker === "!") new PriorityPicker(this.app, priority => this.run(() => this.service.priority(context, priority)), this.putBack(context)).open();
    else if (marker in SECTION_MARKERS) { await this.openInspector("Task", SECTION_MARKERS[marker]); await this.run(async () => this.service.restore(context, await this.repo.read(id))); }
    else if (marker === PROJECT_MARKER) this.pickProjects(await this.repo.read(id), context);
    else if (marker === NOTE_MARKER) this.convertToNote(await this.repo.read(id), context, true);
    else if (marker === RECURRING_MARKER) this.pickRecurrence(await this.repo.read(id), context, true);
    else if (marker === TIME_MARKER) await this.addTime(await this.repo.read(id), context);
    else if (marker === SUBTASK_MARKER) await this.addSubtaskFromMarker(await this.repo.read(id), context);
    else if (marker === BLOCKED_MARKER) this.pickBlocked(await this.repo.read(id), context, true);
    else await this.run(() => this.service.marker(context, marker));
  }
  /**
   * Opens the Schedule dialog for a task: its days and their times, in one place. `typed` is set when the person typed `<` on the todo, so closing without saving puts the todo's
   * marker back (`<` while it is scheduled away from that note).
   */
  async pickSchedule(task: Task, context?: Context, typed = false): Promise<void> {
    const now = Date.now(); const today = localDate(); const dayOf = (b: WorkSession) => localDate(new Date(b.start)); const begun = (b: WorkSession) => Date.parse(b.start) <= now;
    // A block on a day the task is not scheduled for (planned before days were kept, or made in another time zone) shows as a day of its own: no planned time is out of sight.
    const ahead = [...new Set([...task.scheduled_dates, ...task.planned_sessions.filter(b => !begun(b)).map(dayOf)])].filter(day => day >= today).sort();
    const days = [];
    for (const date of ahead) {
      const note = this.repo.file(this.service.daily.path(date)); const missing = note ? !parseTasks(await this.repo.readText(note)).some(t => t.id === task.id) : false;
      days.push({ date, blocks: task.planned_sessions.filter(b => dayOf(b) === date && !begun(b)), locked: task.planned_sessions.filter(b => dayOf(b) === date && begun(b)), missing });
    }
    const others = (await this.repo.list()).filter(t => t.id !== task.id); const own = context ? this.service.daily.date(context.file.path) : null;
    const load = (day: string, blocks: WorkSession[]) => {
      const [y, m, d] = day.split("-").map(Number); const from = new Date(y, m - 1, d).getTime(), to = new Date(y, m - 1, d + 1).getTime();
      const theirs = others.filter(plannable).flatMap(t => plansIn(t, from, to, now).map(b => ({ title: t.title, b })));
      const clash = theirs.find(o => blocks.some(b => Date.parse(b.start) < Date.parse(o.b.end) && Date.parse(o.b.start) < Date.parse(b.end)))?.title ?? null;
      return { seconds: [...theirs.map(o => o.b), ...blocks].reduce((sum, b) => sum + overlap([b], [from, to]), 0), clash };
    };
    const hint = await this.budgetHint(task); const budget = (blocks: WorkSession[]) => hint([...task.planned_sessions.filter(b => begun(b) || !ahead.includes(dayOf(b))), ...blocks]);
    const back = typed && context ? () => {
      const marker = this.service.lineMarker(context, task) ?? (task.scheduled_dates.length && !(own && task.scheduled_dates.includes(own)) ? "<" : markerOf(task));
      if (marker !== "<") void this.run(() => this.service.clean(context, marker));
    } : undefined;
    new ScheduleModal(this.app, {
      title: task.title, days, earlier: task.scheduled_dates.filter(day => day < today), highlight: own ?? undefined, load, budget,
      state: task.recurring ? "recurring" : task.status === "completed" || task.status === "canceled" ? "closed" : "open",
      save: draft => this.run(() => this.service.saveSchedule(task.id, draft, context)).then(() => this.planningTick()), cancelled: back,
      reopen: () => { void this.run(() => this.service.status(task.id, "open", context)).then(async () => this.pickSchedule(await this.repo.read(task.id), context)).catch(report); },
      // From a typed `<`, cancelling Repeat also gives the todo its marker back.
      repeat: () => this.pickRecurrence(task, context, typed),
    }).open();
  }
  /**
   * What a task's planned time comes to against its own budget and each budget of its projects, one line each ("" with none), for dialogs that change the plan: time blocked for a project
   * is seen against the project's day, week, month and whole budget before it is saved. Given the task's whole list of planned blocks as it would be.
   */
  async budgetHint(task: Task): Promise<(planned: WorkSession[]) => string> {
    const budgeted = task.projects.map(project => [project, this.repo.projectBudgets(project)] as const).filter(([, budgets]) => Object.values(budgets).some(value => value !== null));
    // Time kept under retired todos still counts toward its project, as in the side panel.
    const others = budgeted.length ? [...(await this.repo.list(true)).filter(t => t.id !== task.id), ...(await this.service.retiredWork("1970-01-01", "2999-12-31")).map(item => item.task)] : [];
    const time = (value: number) => formatMinutes(Math.round(value / 60));
    const words = (left: number, budget: number) => left >= 0 ? `${time(left)} of ${time(budget)} left` : `${time(-left)} over the ${time(budget)} budget`;
    return planned => {
      const now = Date.now(); const draft = { ...task, planned_sessions: planned }; const own = budgetUse(draft, now);
      const projects = budgeted.flatMap(([project, budgets]) => (Object.keys(BUDGET_KEYS) as BudgetPeriod[]).flatMap(period => {
        const budget = budgets[period]; if (budget === null) return [];
        const use = projectUse([...others, draft], project, period, budget, now); return [`${projectName(project)} · ${PERIOD_LABELS[period]}: ${words(use.left, use.budget)}`];
      }));
      return [...(own ? [`Planned ${time(own.planned)} · ${words(own.left, own.budget)}`] : []), ...projects].join("\n");
    };
  }
  /** Asks how the task repeats. From a typed `[r]` (`typed`), cancelling puts the todo's own marker back; from the panel there is no marker to put back. */
  pickRecurrence(task: Task, context?: Context, typed = false): void {
    new RecurrencePicker(this.app, localDate(), task.recurring ? explicitRule(taskRule(task), anchorOf(task)) : null, (rule, times, end) => this.run(() => this.service.recurrence(task.id, rule, context, times, end)).then(() => this.planningTick()),
      typed && context ? () => { void this.run(() => this.service.restore(context, task)); } : undefined, task.recurrence_times, task.recurrence_end, anchorOf(task)).open();
  }
  /** Asks why a task is blocked and when it resurfaces. From a typed `[B]` (`typed`), cancelling puts the todo's own marker back. A recurring task repeats on its own and cannot be blocked. */
  pickBlocked(task: Task, context?: Context, typed = false): void {
    const restore = typed && context ? () => { void this.run(() => this.service.restore(context, task)); } : undefined;
    if (task.recurring) { notify("Cannot be blocked", `“${task.title}” repeats on its own.`); restore?.(); return; }
    const initial = { kind: task.blocked_kind ?? "waiting" as const, days: task.blocked_interval_days ?? this.settings.blockedDefaultDays, mode: task.blocked_mode ?? this.settings.blockedDefaultMode };
    new BlockedModal(this.app, task.title, initial, setup => this.run(() => this.service.block(task.id, setup, context)), restore).open();
  }
  /** For a dialog opened by a typed marker: closing it without a choice gives the todo the marker of its own status back (a running timer is `[/]`). Left in the note, Obsidian draws the letter as a ticked box. */
  private putBack(context: Context): () => void {
    return () => { void this.run(async () => this.service.restore(context, await this.repo.read(context.line.id!))); };
  }
  /** `[+]`: puts the todo's own marker back, then adds an empty subtask under it as the command does. */
  private async addSubtaskFromMarker(task: Task, context: Context): Promise<void> {
    await this.run(() => this.service.restore(context, task));
    const active = this.activeEditor();
    if (!active || active.file.path !== context.file.path) { notify("Subtask not added", "Open the note first."); return; }
    await this.addSubtask(active.editor, active.file);
  }
  /** Asks for a block of time on the todo, worked or planned (on the day of its daily note, or today), then puts the todo's own marker back. Cancelling puts the marker back as well. */
  private async addTime(task: Task, context: Context): Promise<void> {
    const at = (time: string) => new Date(`${this.service.daily.date(context.file.path) ?? localDate()}T${time}:00`).toISOString();
    // One dialog for both: a block that has ended is time worked, one still to come is planned.
    new SessionModal(this.app, { heading: "Add time", taskTitle: task.title, start: at("09:00"), end: at("10:00"), kind: null, budget: (hint => (block: WorkSession) => hint([...task.planned_sessions, block]))(await this.budgetHint(task)), save: async (next, kind) => { await this.run(() => kind === "planned" ? this.service.addPlanned(task.id, next) : this.service.addSession(task.id, next)); await this.run(() => this.service.restore(context, task)); this.planningTick(); }, cancelled: this.putBack(context) }).open();
  }
  /** Folders offered for a standalone note. */
  noteFolders(): string[] { return this.app.vault.getAllLoadedFiles().filter(f => f instanceof TFolder && f.path !== "/").map(f => f.path).sort(); }
  /** Template notes: the core Templates plugin's folder when it is set, otherwise notes in a folder called Template(s). */
  templateFiles(): string[] {
    const plugins = (this.app as unknown as { internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: { folder?: string } } } | null } }).internalPlugins;
    const configured = plugins?.getPluginById?.("templates")?.instance?.options?.folder;
    return this.app.vault.getMarkdownFiles().filter(f => configured ? f.path.startsWith(`${configured}/`) : /(^|\/)templates?\//i.test(f.path)).map(f => f.path).sort();
  }
  /** Asks where to put the task's standalone note, then replaces the task by a link to it. From a typed `[n]` (`typed`), cancelling puts the todo's own marker back. */
  convertToNote(task: Task, context?: Context, typed = false): void {
    new NoteConversionModal(this.app, {
      title: task.title, folders: this.noteFolders(), folder: this.settings.noteFolder, templates: this.templateFiles(), exists: notePath => this.repo.file(notePath) !== null,
      tracked: task.work_sessions.length || task.time_tracking_started_at ? formatMinutes(Math.max(1, Math.floor(elapsed(task) / 60))) : undefined,
      convert: options => this.run(async () => {
        await this.service.convertToNote(task.id, options, context);
        this.settings.noteFolder = options.folder; this.saveSettings(false);
        if (this.selectedTaskId === task.id) this.selectedTaskId = null; if (this.context?.line.id === task.id) this.context = null;
        this.eachView(view => { view.module = ""; view.editingModule = ""; view.editingTitle = false; }); this.refresh();
      }),
      cancelled: typed && context ? this.putBack(context) : undefined,
    }).open();
  }
  pickProjects(task: Task, context?: Context): void {
    new ProjectPicker(this.app, this.repo.projectNotes(), task.projects, notes => this.run(async () => { await this.service.projects(task.id, notes); this.rememberProjects(notes);
      // Unticking a project takes the todo out of that project's own note: there is no marker to put back then.
      if (context && parseTasks(await this.repo.readText(context.file)).some(t => t.id === task.id)) await this.service.restore(context, await this.repo.read(task.id));
    }), this.repo.projectFolder(), note => this.repo.projectColor(note), context && this.putBack(context)).open();
  }
  async saveModule(id: string, section: NoteSection, text: string): Promise<void> {
    const file = this.repo.taskFile(id); if (!file) throw new Error("Task note is missing.");
    const before = await this.repo.readText(file);
    await this.repo.write(file, before, writeNoteSection(before, section, text)); this.refresh();
  }
  async convertTodos(file: TFile): Promise<void> {
    await this.run(() => this.service.convertTodos(file));
  }
}
