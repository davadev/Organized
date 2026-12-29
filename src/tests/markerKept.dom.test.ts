// @vitest-environment happy-dom
// What a line says by itself (moved to another day, or this day of a recurring task done or canceled) survives every marker typed over it, whether the dialog is used or closed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MARKERS } from '../longPress';
import { parseTasks } from '../codec';
import { Menu, Modal, Notice, Platform } from './__mocks__/obsidian';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { flush, withTasks } from './longPressSession';
installObsidianDom();
afterEach(() => { vi.useRealTimers(); Platform.isMobile = false; Menu.last = null; Modal.instances.length = 0; document.body.empty(); });
const title = (m: string) => `[${m}] ${LONG_PRESS_MARKERS.find(([x]) => x === m)![1]}`;
const settle = async () => { vi.advanceTimersByTime(50); await flush(); await flush(); };
const open = async (marker: string, shown: string, recurring: boolean) => {
  const s = await withTasks(1, ([id]) => `- [${shown}] Task 1 <!--organized:${id}-->${recurring ? ' <!--organized:repeat-->' : ''}`);
  if (recurring) await s.plugin.repo.update(s.tasks[0].id, t => ({ ...t, recurring: true, recurrence: 'every day', recurrence_periods: [{ start: '2025-12-01', stop: null }] } as any));
  const before = s.text(); await s.press(0, title(marker))!.pick(); await flush(); return { ...s, before, modal: Modal.instances.at(-1) as any };
};
describe('choosing in a marker dialog keeps the marker that was there', () => {
  for (const [shown, recurring] of [['x', true], ['-', true], ['>', false], ['<', false]] as const) {
    for (const marker of ['!', 'j', 't', 'n']) it(`${marker} closed over ${shown}`, async () => { const s = await open(marker, shown, recurring); s.modal.close(); await settle(); expect(s.text()).toBe(s.before); s.done(); });
    it(`! high over ${shown}`, async () => { const s = await open('!', shown, recurring); s.modal.close(); s.modal.onChooseSuggestion('high'); await settle(); expect(s.text()).toBe(s.before); s.done(); });
    it(`t save over ${shown}`, async () => { const s = await open('t', shown, recurring); s.modal.contentEl.querySelector('button').click(); await settle(); expect(s.text()).toBe(s.before); s.done(); });
  }
  it('B on a recurring done todo', async () => { const s = await open('B', 'x', true); await settle(); expect(s.text()).toBe(s.before); s.done(); });
  it('r cancelled on a recurring done todo', async () => { const s = await open('r', 'x', true); s.modal.close(); await settle(); expect(s.text()).toBe(s.before); s.done(); });
  it('a on a recurring done todo', async () => {
    const s = await withTasks(1, ([id]) => `- [x] Task 1 <!--organized:${id}--> <!--organized:repeat-->`); await s.plugin.repo.update(s.tasks[0].id, t => ({ ...t, recurring: true, recurrence: 'every day', recurrence_periods: [{ start: '2025-12-01', stop: null }] } as any));
    vi.spyOn(s.plugin, 'openInspector').mockResolvedValue(); const before = s.text(); await s.press(0, title('a'))!.pick(); await settle(); expect(s.text()).toBe(before); s.done();
  });
  it('keeps the marker without an error when a todo leaves the project note it is unticked in', async () => {
    const s = await withTasks(1, ([id]) => `- [ ] Task 1 <!--organized:${id}-->`); const id = s.tasks[0].id; const p = `${s.plugin.repo.projectFolder()}/P.md`; await s.plugin.service.projects(id, [p]);
    const text = s.h.texts.get(p)!.replace('- [ ] Task 1', '- [j] Task 1'); s.h.texts.set(p, text); s.h.clearActive(); Notice.instances.length = 0;
    s.plugin.pickProjects(await s.read(0), { file: s.h.repo.file(p)!, line: parseTasks(text).find(t => t.id === id)! }); const modal = Modal.instances.at(-1) as any;
    const box = modal.contentEl.querySelector('input[type=checkbox]') as HTMLInputElement; box.checked = false; box.dispatchEvent(new Event('change')); modal.close(); await settle();
    expect((await s.read(0)).projects).toEqual([]); expect(Notice.instances).toHaveLength(0); s.done();
  });
  it('a schedule dialog closed over a forwarded or scheduled todo', async () => { for (const shown of ['>', 'x', '-']) { const s = await open('<', shown, shown !== '>'); s.modal.close(); await settle(); expect(s.text()).toBe(s.before); s.done(); } });
});
