// @vitest-environment happy-dom
// Closing a marker's dialog without its button (a tap outside, Esc, Back) must never leave the marker's letter in the note: Obsidian draws `[j]` as a ticked box, so the todo looked done.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MARKERS } from '../longPress';
import { ProjectPicker } from '../modals';
import type { Status } from '../model';
import { Menu, Modal, Platform } from './__mocks__/obsidian';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { flush, withTasks } from './longPressSession';

installObsidianDom();
afterEach(() => { vi.useRealTimers(); Platform.isMobile = false; Menu.last = null; Modal.instances.length = 0; document.body.empty(); });
const title = (marker: string) => `[${marker}] ${LONG_PRESS_MARKERS.find(([m]) => m === marker)![1]}`;
const line = (marker: string, id: string) => `- [${marker}] Task 1 <!--organized:${id}-->`;
const settle = async () => { vi.runOnlyPendingTimers(); await flush(); await flush(); };
/** Long-presses the todo, picks `marker` and returns the dialog it opens. */
async function dialog(marker: string, status: Status = 'open', shown = ' ') {
  const s = await withTasks(1, ([id]) => line(shown, id)); if (status !== 'open') await s.plugin.service.status(s.tasks[0].id, status);
  await s.press(0, title(marker))!.pick(); await flush();
  expect(s.text()).toBe(line(marker, s.tasks[0].id));
  return { ...s, id: s.tasks[0].id, modal: Modal.instances.at(-1) as any };
}
const tick = (modal: any, index = 0) => { const box = modal.contentEl.querySelectorAll('input[type=checkbox]')[index] as HTMLInputElement; box.checked = !box.checked; box.dispatchEvent(new Event('change')); };
const type = (modal: any, text: string) => { const search = modal.contentEl.querySelector('input[type=search]') as HTMLInputElement; search.value = text; search.dispatchEvent(new Event('input')); };

describe('closing a marker dialog without its button', () => {
  it('puts the todo back to its own marker for projects, priority, note and time', async () => {
    for (const marker of ['j', '!', 'n', 't']) for (const [status, own] of [['open', ' '], ['in_progress', '/'], ['completed', 'x']] as const) {
      const s = await dialog(marker, status, own); s.modal.close(); await settle();
      expect(s.text(), `${marker} ${status}`).toBe(line(own, s.id)); expect((await s.read(0)).status, `${marker} ${status}`).toBe(status); s.done();
    }
  });
  it('saves the projects that were ticked, once, and leaves the todo open', async () => {
    const s = await dialog('j'); const save = vi.spyOn(s.plugin.service, 'projects'); type(s.modal, 'Launch'); tick(s.modal); s.modal.close(); await settle();
    const task = await s.read(0); expect(task.projects).toHaveLength(1); expect(task.projects[0]).toContain('Launch.md'); expect(task.status).toBe('open'); expect(save).toHaveBeenCalledOnce(); expect(s.text()).toBe(line(' ', s.id)); s.done();
  });
  it('writes no project when a tick was taken back or a name was only typed', async () => {
    const s = await dialog('j'); const save = vi.spyOn(s.plugin.service, 'projects'); type(s.modal, 'Launch'); tick(s.modal); tick(s.modal); s.modal.close(); await settle();
    expect(save).not.toHaveBeenCalled(); expect((await s.read(0)).projects).toEqual([]); expect(s.text()).toBe(line(' ', s.id)); s.done();
  });
  it('swapping one project for another counts as a change; the same choice does not', async () => {
    const s = await withTasks(1, ([id]) => line(' ', id)); const save = vi.fn(async () => undefined); const cancelled = vi.fn();
    const swap = new ProjectPicker(s.h.app, ['Alpha.md', 'Beta.md'], ['Alpha.md'], save, '', () => null, cancelled); swap.open(); tick(swap, 0); tick(swap, 1); swap.close(); expect(save).toHaveBeenCalledExactlyOnceWith(['Beta.md']); expect(cancelled).not.toHaveBeenCalled();
    const same = new ProjectPicker(s.h.app, ['Alpha.md', 'Beta.md'], ['Alpha.md'], save, '', () => null, cancelled); same.open(); tick(same, 0); tick(same, 0); same.close(); expect(save).toHaveBeenCalledOnce(); expect(cancelled).toHaveBeenCalledOnce(); s.done();
  });
  it('Save links still saves once and keeps a running task running', async () => {
    const s = await dialog('j', 'in_progress', '/'); const save = vi.spyOn(s.plugin.service, 'projects'); type(s.modal, 'Launch'); tick(s.modal);
    s.modal.contentEl.querySelector('button').click(); await settle(); expect(save).toHaveBeenCalledOnce(); expect(s.text()).toBe(line('/', s.id)); expect((await s.read(0)).time_tracking_started_at).not.toBeNull(); s.done();
  });
  it('a chosen priority is saved although Obsidian closes the list before it reports the choice', async () => {
    const s = await dialog('!', 'in_progress', '/'); s.modal.close(); s.modal.onChooseSuggestion('high'); await settle();
    expect((await s.read(0)).priority).toBe('high'); expect(s.text()).toBe(line('/', s.id)); s.done();
  });
  it('saving a time or making a note is not followed by a clean-up of the old line', async () => {
    const time = await dialog('t'); const clean = vi.spyOn(time.plugin.service, 'clean'); time.modal.contentEl.querySelector('button').click(); await settle(); expect(clean).toHaveBeenCalledOnce(); expect(time.text()).toBe(line(' ', time.id)); time.done();
    const note = await dialog('n'); const cleanNote = vi.spyOn(note.plugin.service, 'clean'); Array.from(note.modal.contentEl.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(b => b.textContent === 'Create note')!.click(); await settle();
    expect(cleanNote).not.toHaveBeenCalled(); expect(note.text()).toContain('[[Task 1'); note.done();
  });
  it('opened from the side panel, closing changes nothing in the note', async () => {
    const s = await withTasks(1, ([id]) => line('>', id)); const clean = vi.spyOn(s.plugin.service, 'clean'); const task = await s.read(0);
    s.plugin.pickProjects(task); (Modal.instances.at(-1) as any).close(); s.plugin.convertToNote(task, { file: s.h.repo.file('Daily/2026-01-01.md')!, line: { id: task.id } as any }); (Modal.instances.at(-1) as any).close(); await settle();
    expect(clean).not.toHaveBeenCalled(); expect(s.text()).toBe(line('>', s.tasks[0].id)); s.done();
  });
});
