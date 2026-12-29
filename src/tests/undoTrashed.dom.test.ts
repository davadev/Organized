// @vitest-environment happy-dom
// A task that went to the trash must not come back as a todo without a task, whichever Undo is pressed.
import { beforeEach, describe, expect, it } from 'vitest';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { Notice } from './__mocks__/obsidian';
import { harness } from './harness';
import { parseTasks } from '../codec';
import { addDays, localDate } from '../model';
installObsidianDom();
const flush = async () => { for (let i = 0; i < 400; i++) await Promise.resolve(); };
const press = async (n: Notice) => { (n.message as DocumentFragment).querySelector<HTMLButtonElement>('.organized-notice-undo')!.click(); await flush(); };
beforeEach(() => { Notice.instances.length = 0; });
const d1 = addDays(localDate(), 3), d2 = addDays(localDate(), 5);
async function rescheduled() {
  const h = harness(); const t = await h.repo.create('Report'); await h.add(`Daily/${d1}.md`, ''); await h.add(`Daily/${d2}.md`, '');
  h.setSettings({ missingSection: 'create' } as any);
  await h.service.saveSchedule(t.id, [{ date: d1, blocks: [] }]);
  await h.service.saveSchedule(t.id, [{ date: d2, from: d1, blocks: [] }]);
  const notice = Notice.instances.filter(n => n.text.startsWith('Schedule saved')).at(-1)!;
  return { h, t, notice };
}
const ids = (h: any) => [...h.texts].flatMap(([p, x]: any) => p.startsWith('Tasks/') || !p.endsWith('.md') ? [] : parseTasks(x).filter(k => k.id).map(k => [p, k.id]));
describe('older undo', () => {
  it('convertToTodo then older Undo leaves no dangling id', async () => {
    const { h, t, notice } = await rescheduled();
    await h.service.convertToTodo(t.id, 'Report', { path: 'N.md' } as any, () => {}); expect(ids(h)).toEqual([]);
    await press(notice); expect(ids(h)).toEqual([]);
  });
  it('deleteTask then older Undo leaves no dangling id', async () => {
    const { h, t, notice } = await rescheduled();
    await h.service.deleteTask(t.id); expect(ids(h)).toEqual([]);
    await press(notice); expect(ids(h)).toEqual([]);
  });
  it('deleteTask then the undo COMMAND', async () => {
    const { h, t } = await rescheduled(); await h.service.deleteTask(t.id); await h.service.undo(); expect(ids(h)).toEqual([]);
  });
  it('retire trash then older Undo', async () => {
    const { h, notice } = await rescheduled();
    await h.service.retireTasks({ which: 'all', olderThanDays: 0, lines: 'plain', keep: 'title', notes: 'trash', yaml: 'keep' } as any, async () => 'b'); expect(ids(h)).toEqual([]);
    await press(notice); expect(ids(h)).toEqual([]);
  });
  it('puts back what it can and names the rest', async () => {
    const h = harness(); const t = await h.repo.create('Gone'); const a: any = await h.add('A.md', 'new'); const b: any = await h.add('B.md', 'typed since'); const c: any = await h.add('C.md', '- [ ] Gone');
    h.service.undoChanges = [{ file: a, before: 'old', after: 'new' }, { file: b, before: 'old', after: 'new' }, { file: c, before: `- [ ] Gone <!--organized:${t.id}-->`, after: '- [ ] Gone' }];
    await h.repo.trashNote(h.repo.taskFile(t.id)!); await h.service.undo();
    expect([h.texts.get('A.md'), h.texts.get('B.md'), h.texts.get('C.md')]).toEqual(['old', 'typed since', '- [ ] Gone']);
    expect(Notice.instances.at(-1)?.text).toContain('concurrent edits in: B.md. A task is no longer there, so its todo was not brought back in: C.md');
    h.service.undoChanges = [{ file: c, before: `- [ ] Gone <!--organized:${t.id}-->`, after: '- [ ] Gone' }]; await h.service.undo(); expect(Notice.instances.at(-1)?.text).toBe('Not everything was undone: A task is no longer there, so its todo was not brought back in: C.md');
  });
});
describe('turning a task back into a regular todo when something is in the way', () => {
  const start = async () => { const h = harness(); const t = await h.repo.create('X'); for (const p of ['A.md', 'B.md', 'C.md']) await h.add(p, `- [ ] X <!--organized:${t.id}-->\n`); return { h, t, from: h.repo.file('A.md')! }; };
  it('one refused restore does not stop the others, and the real error is told', async () => {
    const { h, t, from } = await start(); h.raw.fileManager.trashFile.mockImplementationOnce(async () => { h.texts.set('C.md', `${h.texts.get('C.md')!}typed\n`); throw new Error('locked'); });
    await expect(h.service.convertToTodo(t.id, 'X', from, () => {})).rejects.toThrow('locked'); expect(ids(h).map((x: any) => x[0])).toEqual(['A.md', 'B.md']); expect(Notice.instances.at(-1)?.text).toContain('The todo in C.md changed meanwhile');
  });
  it('a task note that cannot be read is named and nothing changes', async () => {
    const { h, t, from } = await start(); const note = h.repo.taskFile(t.id)!; h.texts.set(note.path, h.texts.get(note.path)!.replace('---\n', '---\nmine: "oops\n')); await h.repo.track(note);
    await expect(h.service.convertToTodo(t.id, 'X', from, () => {})).rejects.toThrow(`${note.path} cannot be read`); expect(ids(h)).toHaveLength(3); expect(h.confirm).not.toHaveBeenCalled();
  });
  it('a todo in the description of another task loses its id too', async () => {
    const { h, t } = await start(); const host = await h.repo.create('Host'); const note = h.repo.taskFile(host.id)!; h.texts.set(note.path, `${h.texts.get(note.path)!}- [ ] X <!--organized:${t.id}-->\n`);
    await h.service.convertToTodo(t.id, 'X', note, () => {}); expect(h.texts.get(note.path)).not.toContain(t.id); expect(h.texts.get(note.path)).toContain('- [ ] X'); expect(h.repo.taskFile(host.id)).toBeTruthy();
  });
});
