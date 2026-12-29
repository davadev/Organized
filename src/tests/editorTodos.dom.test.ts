// @vitest-environment happy-dom
// Edits around a todo, as a person or phone keyboard makes them: a plain todo is never asked about, a new checkbox is asked about once, and moving a linked todo to another line does not run its marker.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorState, Transaction } from '@codemirror/state';
import Organized from '../main';
import { harness } from './harness';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { Modal, Notice } from './__mocks__/obsidian';
import { isKeepAsTodo } from '../modals';
import { localDate, nextDate } from '../model';
installObsidianDom();
const flush = async () => { for (let i = 0; i < 300; i++) await Promise.resolve(); };
afterEach(() => { window.localStorage.clear(); vi.restoreAllMocks(); vi.useRealTimers(); document.body.empty(); Notice.instances.length = 0; Modal.instances.length = 0; });
async function open(text: string, path = 'N.md') {
  vi.useFakeTimers(); const h = harness(); (h.app.workspace as any).layoutReady = false;
  const plugin = new Organized(h.app, { id: 'organized', name: 'Organized', author: 'davadev', version: '0.0.0', minAppVersion: '1.7.2', description: '', isDesktopOnly: false });
  await plugin.onload(); h.layout.forEach(fn => fn()); vi.useRealTimers(); await flush();
  const file: any = await h.add(path, text); const editor = h.setActive(file, text);
  const edit = async (from: number, to: number, insert: string, event: string | null = 'input.type', caret = from + insert.length) => {
    const before = editor.getValue(); const s = EditorState.create({ doc: before }); const t = s.update({ changes: { from, to, insert }, annotations: event ? Transaction.userEvent.of(event) : [] });
    const after = t.state.doc.toString(); editor.setValue(after); editor.setCursor(editor.offsetToPos(caret));
    plugin.onEditorUpdate({ startState: s, state: t.state, transactions: [t], changes: t.changes, docChanged: true, selectionSet: true } as any); await flush();
  };
  return { h, plugin, file, editor, edit };
}
const noAsk = async (start: string, steps: [number, number, string, string?][], end: string) => {
  const o = await open(start); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue();
  for (const s of steps) await o.edit(...s); expect(o.editor.getValue()).toBe(end); expect(pick).not.toHaveBeenCalled();
};
const keep = async (o: Awaited<ReturnType<typeof open>>) => { const p = Modal.instances.at(-1) as any; p.onChooseSuggestion(p.getSuggestions('').find(isKeepAsTodo)); p.close(); await flush(); };
describe('plain todo is never asked about', () => {
  it('A1 marker typed before old one, back to space', () => noAsk('- [/] Buy', [[3, 3, ' '], [4, 5, '', 'delete.forward']], '- [ ] Buy'));
  it('A2 marker typed after old one, old erased', () => noAsk('- [/] Buy', [[4, 4, ' '], [3, 4, '', 'delete.backward']], '- [ ] Buy'));
  it('A3 typed x beside the space, x removed again', () => noAsk('- [ ] Buy', [[3, 3, 'x'], [3, 4, '', 'delete.backward']], '- [ ] Buy'));
  it('B1 Enter at line start pushes it down', () => noAsk('- [ ] Buy', [[0, 0, '\n', 'input']], '\n- [ ] Buy'));
  it('B2 Backspace at line start, blank line above', () => noAsk('Prose\n\n- [ ] Buy', [[6, 7, '', 'delete.backward']], 'Prose\n- [ ] Buy'));
  it('B3 delete prose line above', () => noAsk('Prose\n- [ ] Buy', [[0, 6, '', 'delete.line']], '- [ ] Buy'));
  it('B4 delete done plain todo above', () => noAsk('- [x] Done\n- [ ] Buy', [[0, 11, '', 'delete.line']], '- [ ] Buy'));
  it('C1 space after bracket removed and retyped', () => noAsk('- [ ] Buy', [[5, 6, '', 'delete.backward'], [5, 5, ' ']], '- [ ] Buy'));
  it('C2 Tab (code block) then Shift Tab', () => noAsk('- [ ] Buy', [[0, 0, '\t', 'input.indent'], [0, 1, '', 'delete.dedent']], '- [ ] Buy'));
  it('C3 title cleared and retyped', () => noAsk('- [ ] Buy', [[6, 9, '', 'delete.selection'], [6, 6, 'S']], '- [ ] S'));
});
describe('kept', () => {
  it('K1 type, backspace, type', async () => { const o = await open(''); await o.edit(0, 0, '- [ ] '); expect(Modal.instances).toHaveLength(1); await keep(o); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); await o.edit(6, 6, 'c'); await o.edit(6, 7, '', 'delete.backward'); await o.edit(6, 6, 'd'); expect(pick).not.toHaveBeenCalled(); });
  it('K2 kept, edit another line, come back', async () => { const o = await open('\nProse'); await o.edit(0, 0, '- [ ] '); await keep(o); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); await o.edit(12, 12, '!'); await o.edit(6, 6, 'c'); expect(o.editor.getValue()).toBe('- [ ] c\nProse!'); expect(pick).not.toHaveBeenCalled(); });
  it('K3 closed with Escape, then typed', async () => { const o = await open(''); await o.edit(0, 0, '- [ ] '); (Modal.instances.at(-1) as any).close(); await flush(); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); await o.edit(6, 6, 'c'); expect(pick).not.toHaveBeenCalled(); });
  it('K4 kept, multi-char replacement', async () => { const o = await open('- [ ]'); await o.edit(5, 5, ' '); await keep(o); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); await o.edit(6, 6, 'Buy', 'input.type.compose'); await o.edit(6, 9, 'Buying', 'input.type.compose'); expect(pick).not.toHaveBeenCalled(); });
});
describe('new checkbox asks once', () => {
  const asks = async (start: string, steps: [number, number, string, string?][], n = 1) => { const o = await open(start); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); for (const s of steps) await o.edit(...s); expect(pick, o.editor.getValue()).toHaveBeenCalledTimes(n); };
  it('N1 auto pair', () => asks('- ', [[2, 2, '[]'], [3, 3, ' '], [5, 5, ' ']]));
  it('N3 numbered', () => asks('1. x', [[3, 3, '[ ] ']]));
  it('N4 Enter in plain list above another plain', () => asks('- [ ] A\n- [ ] B', [[7, 7, '\n- [ ] ', 'input'], [14, 14, 'c']]));
  it('N5 toolbar turns bullet with text into checkbox, no event', () => asks('- Buy', [[2, 2, '[ ] ', undefined]]));
  it('N8 Enter between plain todos then first char, no event on Enter', () => asks('- [ ] A\n- [ ] B', [[7, 7, '\n- [ ] ', null as any], [14, 14, 'c']]));
  it('N6 erased marker, then line deleted, new typed', () => asks('- [ ] Buy', [[3, 4, ''], [0, 8, ''], [0, 0, '- [ ] ']]));
});
describe('linked line shifts', () => {
  for (const m of ['>', '<', 'x', 'B', '!', ' ', '/', '-']) for (const [name, start, step] of [
    ['enter', (l: string) => l, [0, 0, '\n', 'input']], ['backspace', (l: string) => `\n${l}`, [0, 1, '', 'delete.backward']], ['delete line above', (l: string) => `- [k] Other\n${l}`, [0, 12, '', 'delete.line']]] as const)
    it(`L ${name} [${m}]`, async () => { const o = await open('', 'Daily/2026-01-02.md'); const t = await o.plugin.repo.create('T'); o.editor.setValue(start(`- [${m}] T <!--organized:${t.id}-->`)); const trig = vi.spyOn(o.plugin, 'trigger').mockResolvedValue(); await o.edit(...(step as unknown as [number, number, string, string])); expect(trig).not.toHaveBeenCalled(); });
  it('L real: Enter above a forwarded todo in an old note', async () => {
    const o = await open('', 'Daily/2026-01-02.md'); const t = await o.plugin.repo.create('T'); await o.plugin.repo.update(t.id, x => ({ ...x, status: 'completed' }));
    o.editor.setValue(`- [>] T <!--organized:${t.id}-->`); const before = await o.plugin.repo.read(t.id); await o.edit(0, 0, '\n', 'input'); await flush();
    expect(await o.plugin.repo.read(t.id)).toEqual(before); });
  it('L real: Enter above an old open line of a completed task', async () => {
    const o = await open('', 'Daily/2026-01-02.md'); const t = await o.plugin.repo.create('T'); await o.plugin.repo.update(t.id, x => ({ ...x, status: 'in_progress' }));
    o.editor.setValue(`- [x] T <!--organized:${t.id}-->`); await o.edit(0, 0, '\n', 'input'); await flush(); expect((await o.plugin.repo.read(t.id)).status).toBe('in_progress'); });
});
const mark = (id: string) => `<!--organized:${id}-->`;
describe('real effects', () => {
  it('R1 deleting the line above an old forwarded todo forwards the task again', async () => {
    const today = localDate(), old = '2026-01-02', o = await open('', `Daily/${old}.md`); const t = await o.plugin.repo.create('T'); await o.plugin.repo.update(t.id, x => ({ ...x, scheduled_dates: [today], scheduled: today } as any));
    await o.h.add(`Daily/${today}.md`, `- [ ] T ${mark(t.id)}`); const tom = `Daily/${nextDate(today)}.md`; await o.h.add(tom, '');
    o.editor.setValue(`junk\n- [>] T ${mark(t.id)}`); await o.edit(0, 5, '', 'delete.line'); await flush(); await flush();
    const a = await o.plugin.repo.read(t.id); expect({ days: a.scheduled_dates, today: o.h.texts.get(`Daily/${today}.md`), tom: o.h.texts.get(tom), hist: a.movement_history.length }).toEqual({ days: [today], today: `- [ ] T ${mark(t.id)}`, tom: '', hist: 0 });
  });
  it('R2 deleting the line above an old done todo completes the reopened task and its subtasks', async () => {
    const today = localDate(), o = await open('', `Daily/2026-01-02.md`); const t = await o.plugin.repo.create('T'); const c = await o.plugin.repo.create('C'); await o.plugin.repo.update(t.id, x => ({ ...x, subtasks: ['[[C]]'] }));
    await o.h.add(`Daily/${today}.md`, `- [ ] T ${mark(t.id)}\n\t- [ ] C ${mark(c.id)}`);
    o.editor.setValue(`junk\n- [x] T ${mark(t.id)}`); await o.edit(0, 5, '', 'delete.line'); await flush(); await flush();
    expect([(await o.plugin.repo.read(t.id)).status, (await o.plugin.repo.read(c.id)).status, o.h.texts.get(`Daily/${today}.md`)]).toEqual(['open', 'open', `- [ ] T ${mark(t.id)}\n\t- [ ] C ${mark(c.id)}`]);
  });
  it('R3 deleting the line above a [<] todo opens the Schedule dialog', async () => {
    const o = await open('', `Daily/${localDate()}.md`); const t = await o.plugin.repo.create('T'); o.editor.setValue(`junk\n- [<] T ${mark(t.id)}`); await o.edit(0, 5, '', 'delete.line'); await flush(); expect(Modal.instances).toHaveLength(0);
  });
});
describe('a linked todo pushed in and out of a code block', () => {
  it('does not run its marker again, and a marker typed after erasing the old one still acts', async () => {
    const o = await open('', 'Daily/2026-01-02.md'); const t = await o.plugin.repo.create('T'); o.editor.setValue(`- [<] T ${mark(t.id)}`); const trigger = vi.spyOn(o.plugin, 'trigger').mockResolvedValue();
    await o.edit(0, 0, '\t', 'input.indent'); await o.edit(0, 1, '', 'delete.dedent'); expect(trigger).not.toHaveBeenCalled();
    await o.edit(3, 4, '', 'delete.backward'); await o.edit(3, 3, '!'); expect(trigger).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ was: '<', line: expect.objectContaining({ marker: '!' }) }));
  });
  it('remembers a half-typed todo only in its own note', async () => {
    const o = await open('- [ ] Buy'); const pick = vi.spyOn(o.plugin, 'pickTask').mockResolvedValue(); await o.edit(3, 4, '', 'delete.backward');
    const other: any = await o.h.add('Other.md', '- [] Buy'); const editor = o.h.setActive(other, '- [] Buy'); const s = EditorState.create({ doc: '- [] Buy' }); const t = s.update({ changes: { from: 3, insert: ' ' }, annotations: Transaction.userEvent.of('input.type') });
    editor.setValue('- [ ] Buy'); editor.setCursor({ line: 0, ch: 4 }); o.plugin.onEditorUpdate({ startState: s, state: t.state, transactions: [t], changes: t.changes, docChanged: true, selectionSet: true } as any); await flush(); expect(pick).toHaveBeenCalledOnce();
  });
});
