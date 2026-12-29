// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installObsidianDom } from "./__mocks__/obsidianDom";
import { harness } from "./harness";
import { parseTasks } from "../codec";
import { localDate, nextDate } from "../model";
import { Notice } from "./__mocks__/obsidian";
import { byPriority, report } from "../service";
import { DAILY } from "../recurrence";
import { splitNote } from "../repository";

installObsidianDom();
beforeEach(() => { Notice.instances.length = 0; });
describe("repository and explicit task actions", () => {
  it("creates canonical Markdown once, validates metadata, preserves unknown fields", async () => {
    const h = harness(); const task = await h.repo.create('A "quoted" task');
    expect(await h.repo.read(task.id)).toEqual(task); expect(await h.repo.list()).toEqual([task]);
    await h.add('Tasks/broken.md', '---\nid: nope\n---\n'); expect(await h.repo.list()).toEqual([task]);
    await h.repo.update(task.id, t => ({ ...t, starred: true })); expect((await h.repo.read(task.id)).starred).toBe(true);
    await expect(h.repo.read('missing1')).rejects.toThrow('Missing task'); await expect(h.repo.update('missing1', t => t)).rejects.toThrow('missing');
    h.raw.fileManager.processFrontMatter.mockImplementationOnce(async () => undefined);
    await expect(h.repo.update(task.id, t => t)).rejects.toThrow('did not complete');
    expect(splitNote('plain')).toEqual({ frontmatter: {}, body: 'plain' });
    expect(splitNote('---\n[]\n---\nbody')).toEqual({ frontmatter: {}, body: 'body' });
  });
  it("serializes writes and recovers after rejection", async () => {
    const h = harness(); const order: number[] = [];
    const a = h.repo.serial(async () => { order.push(1); throw Error('failed'); });
    const b = h.repo.serial(async () => { order.push(2); return 42; });
    await expect(a).rejects.toThrow(); expect(await b).toBe(42); expect(order).toEqual([1, 2]);
  });
  it("uses Editor transactions for active notes, Vault.process otherwise, refuses concurrent edits", async () => {
    const h = harness(); const file: any = await h.add('Note.md', 'Before'); const editor = h.setActive(file);
    await h.repo.write(file, 'Before', 'Between'); expect(editor.getValue()).toBe('Between'); expect(editor.transaction).toHaveBeenCalledOnce(); expect(h.raw.vault.process).not.toHaveBeenCalled();
    await expect(h.repo.write(file, 'stale', 'bad')).rejects.toThrow('concurrently');
    await h.repo.write(file, 'Between', 'Between'); expect(editor.transaction).toHaveBeenCalledOnce();
    await h.repo.write(file, 'Between', 'Bxtween'); expect(editor.getValue()).toBe('Bxtween');
    h.clearActive(); await h.repo.write(file, 'Before', 'After'); expect(h.texts.get(file.path)).toBe('After');
    await expect(h.repo.write(file, 'Before', 'oops')).rejects.toThrow('concurrently');
    expect(h.repo.file('missing.md')).toBeNull();
  });
  it("handles racing folder and note creation without overwriting", async () => {
    const h = harness(); const file = await h.repo.ensure('Nested/Folder/Note.md', 'first');
    expect(await h.repo.ensure('Nested/Folder/Note.md', 'overwrite')).toBe(file); expect(await h.repo.readText(file)).toBe('first');
    h.raw.vault.createFolder.mockImplementationOnce(async (p: string) => { h.files.set(p, {} as any); throw Error('race'); });
    await h.repo.ensure('Race/Note.md');
    h.raw.vault.createFolder.mockRejectedValueOnce(Error('permission')); await expect(h.repo.ensure('Denied/Note.md')).rejects.toThrow('permission');
    h.raw.vault.create.mockImplementationOnce(async (p: string, text: string) => { const existing = file as any; h.files.set(p, existing); throw Error('race'); });
    expect(await h.repo.ensure('Raced.md')).toBe(file);
    h.raw.vault.create.mockRejectedValueOnce(Error('permission')); await expect(h.repo.ensure('Denied.md')).rejects.toThrow('permission');
  });
  it("attaches explicitly, never creates a provisional record, preserves a stale editor", async () => {
    const h = harness(); const file: any = await h.add('Note.md', '- [ ] Draft'); const task = await h.repo.create('Canonical');
    let context = { file, line: parseTasks(await h.repo.readText(file))[0] };
    context = await h.service.attach(context, task); expect(context.line.id).toBe(task.id); expect(h.texts.get('Note.md')).toContain('Canonical');
    await expect(h.service.attach(context, task)).rejects.toThrow('already linked');
    const independent = await h.repo.create('Independent'); context = await h.service.attach(context, independent, true); expect(context.line.id).toBe(independent.id);
    h.texts.set('Note.md', 'no task'); await expect(h.service.resolve(context)).rejects.toThrow('context changed');
    expect(await h.repo.list()).toHaveLength(2);
  });
  it("schedules/reschedules, retains identity and origin, never injects a date into task source", async () => {
    const h = harness(); const task = await h.repo.create('Schedule'); const file: any = await h.add('Daily/2026-01-01.md', `# Work\n- [<] Schedule <!--organized:${task.id}-->`);
    let context = { file, line: parseTasks(await h.repo.readText(file))[0] };
    await h.service.schedule(context, '2026-01-02');
    expect(h.texts.get(file.path)).not.toContain('2026-01-02'); expect(parseTasks(h.texts.get('Daily/2026-01-02.md')!)[0]).toMatchObject({ id: task.id, marker: ' ', section: [{ level: 1, text: 'Work', ordinal: 0 }] });
    await h.service.schedule(context, '2026-01-02'); expect(parseTasks(h.texts.get('Daily/2026-01-02.md')!)).toHaveLength(1); expect((await h.repo.read(task.id)).movement_history).toHaveLength(1);
    await h.service.schedule(context, '2026-01-03'); expect(h.texts.get('Daily/2026-01-02.md')).not.toContain(task.id); expect((await h.repo.read(task.id)).movement_history[1].kind).toBe('reschedule');
    h.texts.set('Daily/2026-01-03.md', h.texts.get('Daily/2026-01-03.md')! + `\n- [ ] Duplicate <!--organized:${task.id}-->`);
    await h.service.schedule(context, '2026-01-04'); expect(h.texts.get('Daily/2026-01-03.md')).toContain('Duplicate'); expect(Notice.instances.at(-1)?.text).toBe(`“${task.title}” is on 2 lines: They are in Daily/2026-01-03.md. Neither line there was removed; delete the ones you no longer need.`);
    const plain: any = await h.add('Plain.md', '- [<] unlinked'); await expect(h.service.schedule({ file: plain, line: parseTasks('- [<] unlinked')[0] }, '2026-01-02')).rejects.toThrow('Attach');
  });
  it("unschedules: the date goes, the scheduled-away todo reopens and the copy on the scheduled day is removed", async () => {
    const h = harness(); const task = await h.repo.create('Unplan'); const file: any = await h.add('Daily/2026-01-01.md', `- [<] Unplan <!--organized:${task.id}-->`);
    await h.service.unschedule(task.id); expect(h.texts.get(file.path)).toContain('[<]'); expect((await h.repo.read(task.id)).scheduled).toBeNull();
    await h.service.schedule({ file, line: parseTasks(await h.repo.readText(file))[0] }, '2026-01-02'); expect((await h.repo.read(task.id)).scheduled).toBe('2026-01-02');
    await h.service.unschedule(task.id);
    expect((await h.repo.read(task.id)).scheduled).toBeNull(); expect(h.texts.get(file.path)).toContain('[ ] Unplan'); expect(h.texts.get('Daily/2026-01-02.md')).not.toContain(task.id);
    expect((await h.repo.read(task.id)).movement_history).toHaveLength(1);
    const kept = await h.repo.create('Edited'); await h.repo.update(kept.id, t => ({ ...t, scheduled: '2026-02-01' })); await h.add('Daily/2026-02-01.md', `- [ ] Edited <!--organized:${kept.id}-->\n- [ ] Edited again <!--organized:${kept.id}-->`);
    await h.service.unschedule(kept.id); expect(h.texts.get('Daily/2026-02-01.md')).toContain('Edited again'); expect(Notice.instances.at(-1)?.text).toBe('“Edited” is on 2 lines: They are in Daily/2026-02-01.md. Neither line there was removed; delete the ones you no longer need.');
  });
  it("forwards from daily and undated notes; active timers keep their original timestamp", async () => {
    const h = harness(); const task = await h.repo.create('Timer'); await h.repo.update(task.id, t => ({ ...t, status: 'in_progress', time_tracking_started_at: '2026-01-01T00:00:00Z' }));
    const file: any = await h.add('Daily/2026-01-01.md', `- [>] Timer <!--organized:${task.id}-->`);
    await h.service.schedule({ file, line: parseTasks(await h.repo.readText(file))[0] }, '2026-01-02', 'forward');
    expect(h.texts.get(file.path)).toContain('[>]'); expect(h.texts.get('Daily/2026-01-02.md')).toContain('[/]');
    expect((await h.repo.read(task.id)).time_tracking_started_at).toBe('2026-01-01T00:00:00Z');
    const project: any = await h.add('Project.md', `- [>] Timer <!--organized:${task.id}-->`);
    await h.service.schedule({ file: project, line: parseTasks(await h.repo.readText(project))[0] }, '2026-01-03', 'forward'); expect(h.texts.get('Project.md')).toContain('[ ]');
    await h.service.schedule({ file, line: parseTasks(await h.repo.readText(file))[0] }, '2026-01-01'); expect(h.texts.get(file.path)).toContain('[>]');
  });
  it("a forward typed in a dated note goes to the day after that note, not after today", async () => {
    const h = harness(); const task = await h.repo.create('Later'); const day = nextDate(nextDate(localDate()));
    const file: any = await h.add(`Daily/${day}.md`, `- [>] Later <!--organized:${task.id}-->`); await h.add(`Daily/${nextDate(day)}.md`);
    await h.repo.update(task.id, t => ({ ...t, scheduled_dates: [day] }));
    await h.service.marker({ file, line: parseTasks(await h.repo.readText(file))[0] }, '>');
    expect((await h.repo.read(task.id)).scheduled_dates).toEqual([nextDate(day)]); expect(h.texts.get(`Daily/${nextDate(day)}.md`)).toContain(task.id); expect(h.texts.get(file.path)).toContain('[>]');
    const loose: any = await h.add('Loose.md', `- [>] Later <!--organized:${task.id}-->`); await h.add(`Daily/${nextDate(localDate())}.md`);
    await h.service.marker({ file: loose, line: parseTasks(await h.repo.readText(loose))[0] }, '>'); expect((await h.repo.read(task.id)).scheduled_dates).toContain(nextDate(localDate()));
  });
  it("status propagates only to today/future and undated notes, leaving prior daily history untouched", async () => {
    const h = harness(); const task = await h.repo.create('Status'); const today = localDate();
    for (const p of ['Daily/2020-01-01.md', `Daily/${today}.md`, `Daily/${nextDate(today)}.md`, 'Project.md']) await h.add(p, `- [ ] Status <!--organized:${task.id}-->`);
    await h.add('Forward.md', `- [>] Status <!--organized:${task.id}-->`);
    await h.service.status(task.id, 'completed'); expect(h.texts.get('Daily/2020-01-01.md')).toContain('[ ]'); expect(h.texts.get(`Daily/${today}.md`)).toContain('[x]'); expect(h.texts.get('Project.md')).toContain('[x]'); expect(h.texts.get('Forward.md')).toContain('[x]');
    await h.service.status(task.id, 'canceled'); expect(h.texts.get('Project.md')).toContain('[-]');
    await h.service.status(task.id, 'in_progress'); expect(h.texts.get('Project.md')).toContain('[/]');
    await h.service.status(task.id, 'open'); expect(h.texts.get('Project.md')).toContain('[ ]');
  });
  it("recurring occurrences are independent, generated idempotently and undoable without deleting notes", async () => {
    const h = harness(); const task = await h.repo.create('Repeat'); const today = localDate(); const tomorrow = nextDate(today);
    const file: any = await h.add(`Daily/${today}.md`, `# Work\n- [r] Repeat <!--organized:${task.id}-->`); await h.add(`Daily/${tomorrow}.md`);
    const context = { file, line: parseTasks(await h.repo.readText(file))[0] };
    await h.service.recurrence(task.id, DAILY, context); expect((await h.repo.read(task.id)).recurring).toBe(true); expect(h.texts.get(`Daily/${tomorrow}.md`)).toContain('<!--organized:repeat-->');
    const current = { file, line: parseTasks(await h.repo.readText(file))[0] };
    await h.service.status(task.id, 'completed', current); expect(h.texts.get(file.path)).toContain('[x]'); expect(h.texts.get(`Daily/${tomorrow}.md`)).toContain('[ ]'); expect((await h.repo.read(task.id)).status).toBe('open');
    await h.service.status(task.id, 'canceled', current); expect(h.texts.get(file.path)).toContain('[-]');
    await h.service.status(task.id, 'in_progress', current); expect(h.texts.get(file.path)).toContain('[/]');
    await h.service.status(task.id, 'open'); expect(h.texts.get(file.path)).toContain('[/]');
    await h.service.recurrence(task.id, null); expect(h.texts.get(`Daily/${tomorrow}.md`)).not.toContain(task.id); expect(h.texts.get(file.path)).toContain(task.id);
    await h.service.undo(); expect((await h.repo.read(task.id)).recurring).toBe(true); expect(h.texts.get(`Daily/${tomorrow}.md`)).toContain(task.id);
    const future: any = await h.add('Daily/2099-01-01.md'); await h.service.onDailyCreated(future); await h.service.onDailyCreated(future); expect(parseTasks(await h.repo.readText(future))).toHaveLength(1);
    const other: any = await h.add('Other.md'); await h.service.onDailyCreated(other); expect(h.texts.get('Other.md')).toBe('');
    const past: any = await h.add('Daily/2020-01-01.md'); await h.service.onDailyCreated(past); expect(h.texts.get(past.path)).toBe('');
  });
  it("preserves concurrent edits during undo and missing-section cancellation", async () => {
    const h = harness(); const task = await h.repo.create('Repeat'); await h.add('Daily/2099-01-01.md'); await h.service.recurrence(task.id, DAILY);
    h.texts.set('Daily/2099-01-01.md', 'Concurrent user change'); await h.service.undo(); expect(h.texts.get('Daily/2099-01-01.md')).toBe('Concurrent user change'); expect(Notice.instances.at(-1)?.text).toContain('concurrent');
    h.setSettings({ missingSection: 'ask' }); h.confirm.mockResolvedValue(false);
    const file: any = await h.add('Missing.md'); await expect(h.service.insert(file, { ...task, daily_note_section_path: [{ level: 1, text: 'Work', ordinal: 0 }] }, ' ', false)).rejects.toThrow('canceled'); expect(h.texts.get('Missing.md')).toBe('');
    h.confirm.mockResolvedValue(true); await h.service.insert(file, { ...task, daily_note_section_path: [{ level: 1, text: 'Work', ordinal: 0 }] }, ' ', false); expect(h.texts.get('Missing.md')).toContain('# Work');
  });
  it("auto-forwards latest unfinished occurrences once, respects settings, recurring/completed/future schedules", async () => {
    const h = harness(); const task = await h.repo.create('Carry');
    const recurringMarker = await h.repo.create('Recurring by marker');
    await h.add('Daily/2020-01-01.md', `- [ ] Carry <!--organized:${task.id}-->\n- [r] Recurring <!--organized:${recurringMarker.id}-->`); await h.add('Daily/2020-01-03.md', `# Work\n- [ ] Carry <!--organized:${task.id}-->`);
    const today: any = await h.add(`Daily/${localDate()}.md`);
    h.setSettings({ autoForward: false }); await h.service.reconcile(today); expect(h.texts.get(today.path)).toBe('');
    h.setSettings({ autoForward: true }); await h.service.reconcile(today); expect(h.texts.get(today.path)).toContain(task.id); expect(h.texts.get(today.path)).not.toContain(recurringMarker.id); expect(h.texts.get('Daily/2020-01-01.md')).toContain('[r] Recurring'); expect(h.texts.get('Daily/2020-01-03.md')).toContain('[>]'); expect(h.texts.get('Daily/2020-01-01.md')).toContain('[ ] Carry');
    await h.service.reconcile(today); expect(parseTasks(h.texts.get(today.path)!)).toHaveLength(1); await h.service.undo(); expect(h.texts.get(today.path)).not.toContain(task.id);
    const other = harness(); const record = await other.repo.create('Future'); await other.repo.update(record.id, t => ({ ...t, scheduled: '2099-01-01' }));
    await other.add('Daily/2020-01-01.md', `- [ ] Future <!--organized:${record.id}-->\n- [x] Done <!--organized:done1234-->\n- [ ] Broken <!--organized:broken12-->`);
    // An unfinished todo comes along also when a later day is scheduled; it keeps that day.
    const now: any = await other.add(`Daily/${localDate()}.md`); await other.service.reconcile(now); expect(parseTasks(other.texts.get(now.path)!).map(t => t.id)).toEqual([record.id]); expect((await other.repo.read(record.id)).scheduled_dates).toEqual([localDate(), '2099-01-01']);
    const notice = Notice.instances.at(-1)?.message as DocumentFragment;
    expect(notice.querySelector('.organized-notice-title')?.textContent).toBe('1 task carried to today');
    expect(notice.querySelector('.organized-notice-detail')?.textContent).toBe('Future. 1 task could not be carried; the old line is unchanged.');
    expect(notice.querySelector('.organized-notice-undo')?.textContent).toBe('Undo');
    const plural = harness();
    await plural.add('Daily/2020-01-01.md', '- [ ] Broken <!--organized:broken1234-->\n- [ ] Broken too <!--organized:broken3456-->');
    const pluralToday: any = await plural.add(`Daily/${localDate()}.md`); await plural.service.reconcile(pluralToday);
    expect((Notice.instances.at(-1)?.message as DocumentFragment).querySelector('.organized-notice-detail')?.textContent).toBe('2 tasks could not be carried; the old line is unchanged.');
    const left = Notice.instances.at(-1)?.message as DocumentFragment; expect(left.querySelector('.organized-notice-title')?.textContent).toBe('Unfinished tasks left behind'); expect(left.querySelector('.organized-notice-undo')).toBeNull();
    const many = harness(); const lines: string[] = []; for (const title of ['One', 'Two', 'Three', 'Four']) lines.push(`- [ ] ${title} <!--organized:${(await many.repo.create(title)).id}-->`); await many.add('Daily/2020-01-01.md', lines.join('\n'));
    await many.service.reconcile(await many.add(`Daily/${localDate()}.md`) as any); const four = Notice.instances.at(-1)?.message as DocumentFragment; expect(four.querySelector('.organized-notice-title')?.textContent).toBe('4 tasks carried to today'); expect(four.querySelector('.organized-notice-detail')?.textContent).toBe('One, Two and 2 more.');
  });
  it("expires completed and canceled tasks after retention, unlinks all references, and preserves other records", async () => {
    const h = harness(); const now = Date.now(); const old = new Date(now - 31 * 86400000).toISOString(); const recent = new Date(now - 29 * 86400000).toISOString();
    const completed = await h.repo.create('Old completed'); const canceled = await h.repo.create('Old canceled'); const fresh = await h.repo.create('Recent');
    const open = await h.repo.create('Open'); const recurring = await h.repo.create('Recurring'); const legacy = await h.repo.create('Legacy completed');
    for (const [task, status, closed_at, isRecurring] of [
      [completed, 'completed', old, false], [canceled, 'canceled', old, false], [fresh, 'completed', recent, false],
      [open, 'open', null, false], [recurring, 'canceled', old, true], [legacy, 'completed', null, false],
    ] as const) await h.repo.update(task.id, t => ({ ...t, status, closed_at, recurring: isRecurring }));
    const text = `- [x] Old completed <!--organized:${completed.id}-->\n- [-] Old completed again <!--organized:${completed.id}-->\n- [-] Old canceled <!--organized:${canceled.id}-->\n- [x] Recent <!--organized:${fresh.id}-->\n- [ ] Open <!--organized:${open.id}-->\n- [-] Recurring <!--organized:${recurring.id}-->\n- [x] Legacy <!--organized:${legacy.id}-->`;
    const project: any = await h.add('Project.md', text); const past: any = await h.add('Daily/2020-01-01.md', `- [x] Old completed <!--organized:${completed.id}-->`);
    const other: any = await h.add('Other.md', '- [x] Old canceled <!--organized:' + canceled.id + '-->');
    h.setSettings({ taskRetentionDays: 30, autoForward: false });
    await h.service.reconcile(other); expect(h.repo.taskFile(completed.id)).toBeTruthy();
    const today: any = await h.add(`Daily/${localDate()}.md`); await h.service.reconcile(today);
    const after = h.texts.get(project.path)!;
    expect(after).not.toContain(completed.id); expect(after).not.toContain(canceled.id);
    expect(after).toContain('- [x] Old completed\n- [-] Old completed again\n- [-] Old canceled');
    expect(after).toContain(fresh.id); expect(after).toContain(open.id); expect(after).toContain(recurring.id); expect(after).toContain(legacy.id);
    expect(h.texts.get(past.path)).toBe('- [x] Old completed'); expect(h.texts.get(other.path)).toBe('- [x] Old canceled');
    expect(h.repo.taskFile(completed.id)).toBeNull(); expect(h.repo.taskFile(canceled.id)).toBeNull();
    expect(h.repo.taskFile(fresh.id)).toBeTruthy(); expect(h.raw.fileManager.trashFile).toHaveBeenCalledTimes(2);
    expect(h.changed).toHaveBeenCalledOnce(); expect((Notice.instances.at(-1)?.message as DocumentFragment).querySelector('.organized-notice-detail')?.textContent).toContain('2 tasks moved');
    await h.service.reconcile(today); expect(h.raw.fileManager.trashFile).toHaveBeenCalledTimes(2);
  });
  it("preserves expired task notes when a linked occurrence cannot be safely updated", async () => {
    const h = harness(); const task = await h.repo.create('Conflict');
    await h.repo.update(task.id, t => ({ ...t, status: 'completed', closed_at: new Date(Date.now() - 2 * 86400000).toISOString() }));
    await h.add('A.md', `- [x] Conflict <!--organized:${task.id}-->`); await h.add('B.md', `- [x] Conflict <!--organized:${task.id}-->`);
    const write = vi.spyOn(h.repo, 'write').mockRejectedValue(Error('concurrent change'));
    h.setSettings({ taskRetentionDays: 1, autoForward: false }); const today: any = await h.add(`Daily/${localDate()}.md`); await h.service.reconcile(today);
    expect(h.repo.taskFile(task.id)).toBeTruthy(); expect(h.raw.fileManager.trashFile).not.toHaveBeenCalled();
    expect(h.texts.get('A.md')).toContain(task.id); expect(h.texts.get('B.md')).toContain(task.id); expect(write).toHaveBeenCalled();
    expect((Notice.instances.at(-1)?.message as DocumentFragment).querySelector('.organized-notice-detail')?.textContent).toContain('task notes were preserved');
  });
  it("rejects stale occurrence snapshots and missing canonical files", async () => {
    const h = harness(); const stale = await h.repo.create('Stale');
    await h.repo.update(stale.id, t => ({ ...t, status: 'completed', closed_at: new Date(Date.now() - 2 * 86400000).toISOString() }));
    const note: any = await h.add('Stale.md', `- [x] Stale <!--organized:${stale.id}-->`); const occurrence = (await h.repo.occurrences(stale.id))[0];
    vi.spyOn(h.repo, 'occurrences').mockResolvedValueOnce([{ ...occurrence, tasks: [{ ...occurrence.tasks[0], raw: `${occurrence.tasks[0].raw} changed` }] }]);
    const today: any = await h.add(`Daily/${localDate()}.md`); h.setSettings({ taskRetentionDays: 1, autoForward: false }); await h.service.reconcile(today);
    expect(h.texts.get(note.path)).toContain(stale.id); expect(h.repo.taskFile(stale.id)).toBeTruthy();

    const second = harness(); const orphan = await second.repo.create('Missing canonical'); const orphan2 = await second.repo.create('Also missing');
    for (const item of [orphan, orphan2]) await second.repo.update(item.id, t => ({ ...t, status: 'canceled', closed_at: new Date(Date.now() - 2 * 86400000).toISOString() }));
    const find = second.repo.file.bind(second.repo); vi.spyOn(second.repo, 'file').mockImplementation(path => [orphan.id, orphan2.id].some(id => path === second.repo.taskFile(id)!.path) ? null : find(path));
    second.setSettings({ taskRetentionDays: 1, autoForward: false }); const today2: any = await second.add(`Daily/${localDate()}.md`); await second.service.reconcile(today2);
    expect(second.raw.fileManager.trashFile).not.toHaveBeenCalled(); expect(second.changed).not.toHaveBeenCalled();
    expect((Notice.instances.at(-1)?.message as DocumentFragment).querySelector('.organized-notice-detail')?.textContent).toContain('2 cleanups were incomplete');
  });
  it("reports singular cleanup and skips notices when no records are due", async () => {
    const h = harness(); const task = await h.repo.create('Single expired');
    await h.repo.update(task.id, t => ({ ...t, status: 'completed', closed_at: new Date(Date.now() - 2 * 86400000).toISOString() }));
    h.setSettings({ taskRetentionDays: 1, autoForward: false }); const today: any = await h.add(`Daily/${localDate()}.md`); await h.service.reconcile(today);
    expect((Notice.instances.at(-1)?.message as DocumentFragment).querySelector('.organized-notice-detail')?.textContent).toContain('1 task moved');
    const none = harness(); const fresh = await none.repo.create('Keep'); await none.repo.update(fresh.id, t => ({ ...t, status: 'completed', closed_at: new Date().toISOString() }));
    none.setSettings({ taskRetentionDays: 30, autoForward: false }); const empty: any = await none.add(`Daily/${localDate()}.md`); await none.service.reconcile(empty);
    expect(none.raw.fileManager.trashFile).not.toHaveBeenCalled(); expect(Notice.instances).toHaveLength(1);
  });
  it("links projects idempotently, removes unique occurrences, preserves conflicts", async () => {
    const h = harness(); const task = await h.repo.create('Project task'); await h.service.projects(task.id, ['Project.md']); await h.service.projects(task.id, ['Project.md']);
    expect(parseTasks(h.texts.get('Project.md')!)).toHaveLength(1); expect((await h.repo.read(task.id)).projects).toEqual(['Project.md']);
    await h.service.projects(task.id, []); expect(h.texts.get('Project.md')).not.toContain(task.id);
    await h.service.projects(task.id, ['Project.md']); h.texts.set('Project.md', h.texts.get('Project.md')! + h.texts.get('Project.md')!); await h.service.projects(task.id, []); expect(h.texts.get('Project.md')).toContain(task.id);
  });
  it("converts only unchecked unlinked todos after confirmation and preserves the rest of the note", async () => {
    const h = harness(); const text = '# Work\n- [ ] First\n  - [ ] Nested\n- [x] Done\n- [/] Active\n- [ ] Linked <!--organized:task1234-->\n- [ ] \nprose';
    const file: any = await h.add('Note.md', text);
    h.confirm.mockResolvedValueOnce(false); await h.service.convertTodos(file);
    expect(h.confirm).toHaveBeenCalledWith('Convert 2 unchecked todos in Note.md into Organized tasks?', 'Convert todos', 'Convert');
    expect(h.texts.get('Note.md')).toBe(text); expect(await h.repo.list()).toEqual([]); expect(h.changed).not.toHaveBeenCalled();
    h.confirm.mockResolvedValueOnce(true); await h.service.convertTodos(file);
    const lines = h.texts.get('Note.md')!.split('\n');
    expect(lines[1]).toMatch(/^- \[ \] First <!--organized:[a-zA-Z0-9_-]{8,80}-->$/);
    expect(lines[2]).toMatch(/^  - \[ \] Nested <!--organized:[a-zA-Z0-9_-]{8,80}-->$/);
    expect(lines.slice(3, 8)).toEqual(['- [x] Done', '- [/] Active', '- [ ] Linked <!--organized:task1234-->', '- [ ] ', 'prose']);
    expect((await h.repo.list()).map(t => t.title).sort()).toEqual(['First', 'Nested']);
    expect(h.changed).toHaveBeenCalledOnce(); expect(Notice.instances.at(-1)?.text).toContain('Converted 2 unchecked todos');
    h.confirm.mockClear(); await h.service.convertTodos(file); expect(h.confirm).not.toHaveBeenCalled(); expect(Notice.instances.at(-1)?.text).toContain('No unchecked todos');
    const single: any = await h.add('Single.md', '- [ ] Only one'); h.confirm.mockResolvedValueOnce(true); await h.service.convertTodos(single); expect(h.confirm).toHaveBeenLastCalledWith('Convert 1 unchecked todo in Single.md into Organized tasks?', 'Convert todos', 'Convert');
  });
  it("turns linked tasks back into plain todos, keeps task notes, can be undone and refuses stale notes", async () => {
    const h = harness();
    const a = await h.repo.create('Alpha'); const b = await h.repo.create('Beta');
    const first: any = await h.add('One.md', `# Work\n- [x] Alpha <!--organized:${a.id}-->\n- [/] Beta <!--organized:${b.id}--> <!--organized:repeat-->\n- [ ] Plain\n`);
    const second: any = await h.add('Two.md', `- [ ] Alpha <!--organized:${a.id}-->\r\n  - [ ] Nested <!--organized:repeat-->\r\n`);
    const untouched: any = await h.add('Three.md', '- [ ] Nothing linked\nProse mentioning <!--organized:abc--> is not a task line.\n');
    h.confirm.mockResolvedValueOnce(false); const plain: any = await h.add('Four.md', '- [ ] No comments at all\n'); await h.service.unlinkTasks([first, second, untouched, plain], 'the vault');
    expect(h.confirm).toHaveBeenLastCalledWith(expect.stringContaining('Turn 4 linked tasks in 2 notes back into plain todos?'), 'Convert back to todos', 'Convert'); expect(h.texts.get('One.md')).toContain('organized:');
    h.confirm.mockResolvedValueOnce(true); await h.service.unlinkTasks([first, second, untouched, { path: `Tasks/${a.id}.md` } as any], 'the vault');
    expect(h.texts.get('One.md')).toBe('# Work\n- [x] Alpha\n- [/] Beta\n- [ ] Plain\n'); expect(h.texts.get('Two.md')).toBe('- [ ] Alpha\r\n  - [ ] Nested\r\n'); expect(h.texts.get('Three.md')).toBe('- [ ] Nothing linked\nProse mentioning <!--organized:abc--> is not a task line.\n');
    expect((await h.repo.list()).map(t => t.title).sort()).toEqual(['Alpha', 'Beta']);
    await h.service.undo(); expect(h.texts.get('One.md')).toContain(`<!--organized:${a.id}-->`); expect(h.texts.get('Two.md')).toContain('<!--organized:repeat-->');
    h.confirm.mockClear(); await h.service.unlinkTasks([untouched], 'this note'); expect(h.confirm).not.toHaveBeenCalled(); expect(Notice.instances.at(-1)?.text).toBe('Nothing to convert: No linked tasks to convert back in this note.');
    h.confirm.mockImplementationOnce(async () => { h.texts.set('Two.md', `${h.texts.get('Two.md')}edited\n`); return true; });
    await expect(h.service.unlinkTasks([second], 'this note')).rejects.toThrow('changed while confirming');
    const single: any = await h.add('Single.md', `- [ ] One <!--organized:${a.id}-->`); h.confirm.mockResolvedValueOnce(true); await h.service.unlinkTasks([single], 'this note'); expect(h.confirm).toHaveBeenLastCalledWith(expect.stringContaining('Turn 1 linked task in 1 note back'), 'Convert back to todos', 'Convert');
  });
  it("keeps a task pointing at the note it became when that note is renamed or moved", async () => {
    const h = harness(); const task = await h.repo.create("Tracked"); const other = await h.repo.create("Other");
    await h.repo.update(task.id, t => ({ ...t, converted_to: "Notes/Tracked.md" })); await h.repo.update(other.id, t => ({ ...t, converted_to: "Notes/Other.md" }));
    expect(h.repo.convertedTo("Notes/Tracked.md")).toEqual([task.id]); expect(h.repo.convertedTo("Notes/Missing.md")).toEqual([]);
    await h.service.followRename("Notes/Tracked.md", "Archive/Tracked_v2.md"); expect((await h.repo.list(true)).find(t => t.id === task.id)!.converted_to).toBe("Archive/Tracked_v2.md"); expect((await h.repo.list(true)).find(t => t.id === other.id)!.converted_to).toBe("Notes/Other.md");
    await h.service.followRename("Archive/Tracked_v2.md", "Archive/Tracked_v2"); expect((await h.repo.list(true)).find(t => t.id === task.id)!.converted_to).toBe("Archive/Tracked_v2.md"); expect(h.repo.convertedTo("Archive/Tracked_v2.md")).toEqual([task.id]);
  });
  it("preserves CRLF and indentation while converting and refuses task notes", async () => {
    const h = harness(); const file: any = await h.add('Crlf.md', '- [ ] One\r\n  - [ ] Two\r\n');
    h.confirm.mockResolvedValueOnce(true); await h.service.convertTodos(file);
    const out = h.texts.get('Crlf.md')!;
    expect(out).toMatch(/^- \[ \] One <!--organized:[a-zA-Z0-9_-]{8,80}-->\r\n {2}- \[ \] Two <!--organized:[a-zA-Z0-9_-]{8,80}-->\r\n$/);
    expect(out.match(/\r\n/g)).toHaveLength(2); expect(out.match(/\n/g)).toHaveLength(2);
    const task = await h.repo.create('Task note'); await expect(h.service.convertTodos(h.repo.taskFile(task.id)!)).rejects.toThrow('regular note');
  });
  it("deletes a task only after confirmation, removing every occurrence and trashing its note", async () => {
    const h = harness(); const task = await h.repo.create('Delete me'); const line = `- [ ] Delete me <!--organized:${task.id}-->`;
    await h.add('Daily/2020-01-01.md', `${line}\n- [ ] Keep this`); await h.add('Project.md', line);
    h.confirm.mockResolvedValue(false); expect(await h.service.deleteTask(task.id)).toBe(false); expect(h.repo.taskFile(task.id)).toBeTruthy(); expect(h.texts.get('Project.md')).toContain(task.id);
    await h.service.refs(task.id); h.confirm.mockResolvedValue(true); expect(await h.service.deleteTask(task.id)).toBe(true);
    expect(h.confirm).toHaveBeenLastCalledWith(expect.stringContaining('Delete me'), 'Delete task', 'Delete');
    expect(h.texts.get('Daily/2020-01-01.md')).not.toContain(task.id); expect(h.texts.get('Daily/2020-01-01.md')).toContain('Keep this'); expect(h.texts.get('Project.md')).toBe('');
    expect(h.raw.fileManager.trashFile).toHaveBeenCalledOnce(); expect(await h.repo.list()).toEqual([]);
    const missing = await h.repo.create('Missing note');
    const gonePath = h.repo.taskFile(missing.id)!.path; h.confirm.mockImplementationOnce(async () => { h.files.delete(gonePath); h.texts.delete(gonePath); return true; });
    await expect(h.service.deleteTask(missing.id)).rejects.toThrow('missing');
  });
  it("turns one task back into a regular todo in every note and leaves nothing behind", async () => {
    const h = harness(); const task = await h.repo.create('Oops'); const other = await h.repo.create('Other'); const mark = `<!--organized:${task.id}-->`; const cleared = vi.fn(); const note: any = { path: 'Note.md' };
    const daily = `- [/] Oops ${mark} <!--organized:repeat-->\r\n  - [ ] Other <!--organized:${other.id}-->\r\n- [ ] Plain`; await h.add('Daily/2020-01-01.md', daily); await h.add('Twice.md', `- [x] Oops ${mark}\n- [ ] Oops ${mark}`);
    h.confirm.mockResolvedValueOnce(false); expect(await h.service.convertToTodo(task.id, 'Oops', note, cleared)).toBe(false); expect(cleared).not.toHaveBeenCalled(); expect(h.texts.get('Daily/2020-01-01.md')).toBe(daily); expect(h.repo.taskFile(task.id)).toBeTruthy();
    // The note cannot be trashed: every line gets its id back.
    h.confirm.mockResolvedValue(true); h.raw.fileManager.trashFile.mockRejectedValueOnce(new Error('locked')); const twice = h.texts.get('Twice.md');
    await expect(h.service.convertToTodo(task.id, 'Oops', note, cleared)).rejects.toThrow('locked'); expect(h.texts.get('Daily/2020-01-01.md')).toBe(daily); expect(h.texts.get('Twice.md')).toBe(twice);
    expect(await h.service.convertToTodo(task.id, 'Oops', note, cleared)).toBe(true); expect(h.confirm).toHaveBeenLastCalledWith(expect.stringContaining("moves to Obsidian's trash"), 'Convert back to a regular todo', 'Convert');
    expect(h.texts.get('Daily/2020-01-01.md')).toBe(`- [/] Oops\r\n  - [ ] Other <!--organized:${other.id}-->\r\n- [ ] Plain`); expect(h.texts.get('Twice.md')).toBe('- [x] Oops\n- [ ] Oops');
    expect((await h.repo.list()).map(t => t.title)).toEqual(['Other']); expect(Notice.instances.at(-1)?.text).toContain('Regular todo again');
    await h.service.undo(); expect(h.texts.get('Twice.md')).toBe('- [x] Oops\n- [ ] Oops');
    // The task note was deleted by hand and only the id is left.
    await h.add('Left.md', `- [ ] Left <!--organized:${'g'.repeat(12)}-->`); expect(await h.service.convertToTodo('g'.repeat(12), 'Left', note, cleared)).toBe(true);
    expect(h.confirm).toHaveBeenLastCalledWith(expect.stringContaining('already gone'), expect.anything(), expect.anything()); expect(h.texts.get('Left.md')).toBe('- [ ] Left');
  });
  it("renames all safe occurrences including history and reports duplicate repair", async () => {
    const h = harness(); const task = await h.repo.create('Old'); const line = `- [>] Old <!--organized:${task.id}-->`;
    await h.add('Daily/2020-01-01.md', line); await h.add('Duplicate.md', `${line}\n${line}`);
    await h.service.title(task.id, 'New'); expect(h.texts.get('Daily/2020-01-01.md')).toContain('[>] New'); expect(h.texts.get('Duplicate.md')).toContain('Old');
    await expect(h.service.title(task.id, '\n')).rejects.toThrow('nonempty'); await expect(h.service.title(task.id, 'a\nb')).rejects.toThrow();
  });
  it("indexes references lazily, updates deletions, suppresses other recurring daily dates", async () => {
    const h = harness(); const task = await h.repo.create('Refs'); const line = `- [ ] Refs <!--organized:${task.id}-->`;
    const project: any = await h.add('Project.md', line); await h.add('Daily/2020-01-01.md', line); await h.add(`Daily/${localDate()}.md`, line);
    await h.repo.noteChanged(project); expect(h.raw.vault.read).not.toHaveBeenCalledWith(project);
    expect(await h.service.refs(task.id)).toEqual([`Daily/${localDate()}.md`, 'Daily/2020-01-01.md', 'Project.md']);
    await h.repo.update(task.id, t => ({ ...t, recurring: true })); expect(await h.service.refs(task.id)).toEqual([`Daily/${localDate()}.md`, 'Project.md']);
    h.texts.set(project.path, ''); await h.repo.noteChanged(project); expect(await h.service.refs(task.id)).toEqual([`Daily/${localDate()}.md`]);
    h.files.delete(`Daily/${localDate()}.md`); expect(await h.service.refs(task.id)).toEqual([]);
  });
  it("handles marker lifecycles and priority scope without touching visual-only markers", async () => {
    const h = harness(); const task = await h.repo.create('Actions'); const file: any = await h.add('Note.md', `- [!] Actions <!--organized:${task.id}-->`);
    const context = { file, line: parseTasks(await h.repo.readText(file))[0] };
    await h.service.priority(context, 'high'); expect((await h.repo.read(task.id)).priority).toBe('high'); expect(h.texts.get('Note.md')).toContain('[ ]');
    const fresh = () => ({ file, line: parseTasks(h.texts.get('Note.md')!)[0] });
    for (const marker of ['*', '*', '/', 'x', 'X', '-', ' ', 'k']) await h.service.marker(fresh(), marker);
    expect((await h.repo.read(task.id)).starred).toBe(false); expect((await h.repo.read(task.id)).status).toBe('open');
    await h.service.marker(fresh(), '>'); expect((await h.repo.read(task.id)).scheduled).toBe(nextDate(localDate()));
    await h.service.marker(fresh(), 'r'); expect((await h.repo.read(task.id)).recurring).toBe(false); await h.service.recurrence(task.id, DAILY, fresh()); expect((await h.repo.read(task.id)).recurring).toBe(true);
    await h.service.marker({ file, line: parseTasks('- [k] Visual')[0] }, 'k'); expect((await h.repo.list())).toHaveLength(1);
    await expect(h.service.priority({ file, line: parseTasks('- [!] Plain')[0] }, 'low')).rejects.toThrow();
    report(Error('Visible')); report('String error'); expect(Notice.instances.at(-1)?.text).toContain('String error');
    expect(byPriority([{ ...task, priority: 'none' }, { ...task, priority: 'high' }]).map(t => t.priority)).toEqual(['high', 'none']);
  });
  it("recognizes custom nested daily paths strictly and opens/creates only on action", async () => {
    const h = harness(); h.setSettings({ dailyFolder: '', dailyFormat: 'YYYY/MM/DD' });
    expect(h.service.daily.path('2026-01-02')).toBe('2026/01/02.md'); expect(h.service.daily.date('2026/01/02.md')).toBe('2026-01-02'); expect(h.service.daily.date('2026/1/2.md')).toBeNull(); expect(h.service.daily.date('2026/02/30.md')).toBeNull(); expect(h.service.daily.date('other.txt')).toBeNull();
    expect(() => h.service.daily.path('bad')).toThrow(); await h.service.daily.open(); expect(h.raw.workspace.getLeaf).toHaveBeenCalled();
    h.setSettings({ dailyFolder: 'Daily' }); expect(h.service.daily.date('Other/2026/01/02.md')).toBeNull();
  });
  it("creates daily notes from the configured template and reuses its headings when scheduling", async () => {
    const h = harness(); await h.add('Templates/Daily.md', '# {{title}}\n{{date:dddd}} {{ date }} {{date:YYYY}}\n\n## Todos\n\n## Log\n');
    h.setSettings({ dailyTemplate: 'Templates/Daily.md', dailyFormat: 'YYYY/MM/DD' });
    const file = await h.service.daily.ensure('2026-01-02');
    expect(h.texts.get(file.path)).toBe('# 02\nFriday 2026-01-02 2026\n\n## Todos\n\n## Log\n');
    h.raw.vault.create.mockClear(); await h.texts.set(file.path, 'edited'); expect(await h.service.daily.ensure('2026-01-02')).toBe(file); expect(h.texts.get(file.path)).toBe('edited'); expect(h.raw.vault.create).not.toHaveBeenCalled();
    h.setSettings({ dailyFormat: 'YYYY-MM-DD' });
    const task = await h.repo.create('Scheduled'); await h.service.scheduleTask(task.id, '2026-01-03');
    const text = h.texts.get('Daily/2026-01-03.md')!; expect(text).toContain('# 2026-01-03'); expect(text).toContain(`- [ ] Scheduled <!--organized:${task.id}-->`);
    h.setSettings({ dailyTemplate: 'Templates/Missing.md' }); Notice.instances.length = 0;
    await h.service.daily.ensure('2026-01-04'); expect(h.texts.get('Daily/2026-01-04.md')).toBe(''); expect(Notice.instances.at(-1)?.text).toContain('Templates/Missing.md');
    h.setSettings({ dailyTemplate: '' }); await h.service.daily.ensure('2026-01-05'); expect(h.texts.get('Daily/2026-01-05.md')).toBe('');
  });
  it('keeps project notes out of task-record scans and moves linked projects into the project folder without overwriting', async () => {
    const h = harness(); const folder = h.repo.projectFolder(); expect(folder).toBe('Tasks/Projects'); expect(h.repo.isTaskRecord('Tasks/abc.md')).toBe(true); expect(h.repo.isTaskRecord(`${folder}/Plan.md`)).toBe(false); expect(h.repo.isTaskRecord('Plan.md')).toBe(false);
    const a = await h.repo.create('A'); const b = await h.repo.create('B'); await h.add('Plan.md', `- [ ] A <!--organized:${a.id}-->`); await h.add('Area/Reading.md'); await h.add('Area/Plan.md'); await h.add(`${folder}/Inside.md`, `- [ ] B <!--organized:${b.id}-->`);
    await h.repo.update(a.id, t => ({ ...t, projects: ['Plan.md', 'Area/Reading.md', 'Gone.md'] })); await h.repo.update(b.id, t => ({ ...t, projects: ['Area/Plan.md', `${folder}/Inside.md`, 'Plan.md'] }));
    expect((await h.repo.list()).map(t => t.id)).toHaveLength(2); expect((await h.repo.occurrences(b.id)).map(o => o.file.path)).toEqual([`${folder}/Inside.md`]);
    const unrelated = await h.repo.create('Unrelated'); await h.repo.update(unrelated.id, t => ({ ...t, projects: ['Area/Plan.md'] }));
    h.setSettings({ knownProjects: ['Area/Reading.md', 'Orphan.md'] });
    const result = await h.service.migrateProjects();
    expect(result.moved).toEqual([{ from: 'Plan.md', to: `${folder}/Plan.md` }, { from: 'Area/Reading.md', to: `${folder}/Reading.md` }]); expect(result.skipped).toEqual(['Area/Plan.md']);
    expect(h.texts.has('Plan.md')).toBe(false); expect(h.texts.get(`${folder}/Plan.md`)).toContain(a.id); expect(h.texts.has('Area/Plan.md')).toBe(true);
    expect((await h.repo.read(a.id)).projects).toEqual([`${folder}/Plan.md`, `${folder}/Reading.md`, 'Gone.md']); expect((await h.repo.read(b.id)).projects).toEqual(['Area/Plan.md', `${folder}/Inside.md`, `${folder}/Plan.md`]);
    expect(await h.service.migrateProjects()).toEqual({ moved: [], skipped: ['Area/Plan.md'] });
    const back = await h.service.moveProjects(result.moved.map(m => ({ from: m.to, to: m.from }))); expect(back.skipped).toEqual([]); expect(h.texts.has('Plan.md')).toBe(true); expect((await h.repo.read(a.id)).projects).toEqual(['Plan.md', 'Area/Reading.md', 'Gone.md']);
    h.raw.fileManager.renameFile.mockRejectedValueOnce(Error('locked')); expect((await h.service.moveProjects([{ from: 'Plan.md', to: `${folder}/Plan.md` }])).skipped).toEqual(['Plan.md']);
    await h.service.convertTodos(h.repo.file(`${folder}/Inside.md`)!).catch(() => undefined);
  });
});
