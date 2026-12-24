// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Organized from '../main';
import { RepairPicker } from '../modals';
import { harness } from './harness';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { Modal, Notice } from './__mocks__/obsidian';

installObsidianDom();
const flush = async () => { for (let i = 0; i < 100; i++) await Promise.resolve(); };
const VAULT = ['Rebuild project notes from their tasks', 'Indent subtasks under their parents', 'Rename task notes to their titles'];
const HERE = ['Repair subtask links in this note', 'Remove duplicate recurring lines in this note'];
const LINE = '- [ ] Gym <!--organized:abcd1234--> <!--organized:repeat-->';

describe('the repair command', () => {
  beforeEach(() => { vi.useFakeTimers(); Notice.instances.length = 0; }); afterEach(() => { vi.useRealTimers(); });
  async function setup() {
    const h = harness(); const plugin = new (Organized as any)(h.app, { id: 'organized', dir: 'plugin', version: '9.0.0' }) as Organized; await plugin.onload(); h.layout.forEach(fn => fn()); await flush(); await vi.advanceTimersByTimeAsync(0); await flush();
    const open = () => { (plugin as any).commands.find((c: any) => c.id === 'repair').callback(); return Modal.instances.at(-1) as unknown as RepairPicker; };
    return { h, plugin, open, pick: (title: string) => { const picker = open(); picker.onChooseSuggestion(picker.repairs.find(r => r.title === title)!); } };
  }
  it('lists the repairs of the open note first, and only those of the vault without one', async () => {
    const { h, open } = await setup(); h.clearActive(); expect(open()).toBeInstanceOf(RepairPicker); expect(open().repairs.map(r => r.title)).toEqual(VAULT);
    h.setActive(await h.add('Notes/a.md', '') as any, ''); expect(open().repairs.map(r => r.title)).toEqual([...HERE, ...VAULT]);
    const image: any = await h.add('Notes/a.png', ''); image.extension = 'png'; h.setActive(image, ''); expect(open().repairs.map(r => r.title)).toEqual(VAULT);
  });
  it('finds a repair by its name or by when it helps, and shows both', async () => {
    const { h, open } = await setup(); h.clearActive(); const picker = open(); const found = (query: string) => picker.getSuggestions(query).map(r => r.title);
    expect(found('')).toEqual(VAULT); expect(found(' RENAME ')).toEqual([VAULT[2]]); expect(found('sync')).toEqual([VAULT[0]]); expect(found('nothing like it')).toEqual([]);
    const el = document.createElement('div'); picker.renderSuggestion(picker.repairs[0], el); expect(el.querySelector('.organized-suggestion-title')?.textContent).toBe(VAULT[0]); expect(el.querySelector('.organized-suggestion-meta')?.textContent).toContain('asks first');
  });
  it('runs what was chosen, on the note that was open', async () => {
    const { h, plugin, pick } = await setup(); const file: any = await h.add('Daily/z.md', `${LINE}\n${LINE}\n`); const editor = h.setActive(file, `${LINE}\n${LINE}\n`);
    pick(HERE[1]); await flush(); expect(editor.getValue()).toBe(`${LINE}\n`);
    const links = vi.spyOn(plugin.service, 'repairSubtasks').mockResolvedValue(); pick(HERE[0]); await flush(); expect(links).toHaveBeenCalledExactlyOnceWith(file);
    const rebuild = vi.spyOn(plugin, 'rebuildProjects').mockResolvedValue(); pick(VAULT[0]); await flush(); expect(rebuild).toHaveBeenCalledOnce();
    const nest = vi.spyOn(plugin, 'nestSubtasks').mockResolvedValue(); pick(VAULT[1]); await flush(); expect(nest).toHaveBeenCalledExactlyOnceWith(true);
    const rename = vi.spyOn(plugin, 'migrateTaskNoteNames').mockResolvedValue(); pick(VAULT[2]); await flush(); expect(rename).toHaveBeenCalledExactlyOnceWith(true);
  });
  it('says so when a repair fails', async () => {
    const { plugin, pick } = await setup(); vi.spyOn(plugin, 'rebuildProjects').mockRejectedValue(new Error('disk full')); pick(VAULT[0]); await flush(); expect(Notice.instances.at(-1)?.text).toContain('disk full');
  });
});
