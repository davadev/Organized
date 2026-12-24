// @vitest-environment happy-dom
// Pasting a picture into the side panel's Description: a plain text field ignores it, so the panel saves it as an attachment and embeds it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Organized from '../main';
import { OrganizedInspectorView } from '../view';
import { harness } from './harness';
import { Notice } from './__mocks__/obsidian';
import { installObsidianDom } from './__mocks__/obsidianDom';

installObsidianDom();
afterEach(() => { vi.useRealTimers(); document.body.empty(); Notice.instances.length = 0; });
const flush = async () => { for (let i = 0; i < 120; i++) await Promise.resolve(); };
const picture = (type = 'image/png') => ({ type, arrayBuffer: async () => new ArrayBuffer(4) }) as unknown as File;
async function editing(text = '') {
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 9, 5, 7) }); const h = harness(); const owner = new Organized(h.app, { id: 'organized', version: '0.0.0' } as any); await owner.onload();
  const leaf: any = { app: h.app }; const view = new OrganizedInspectorView(leaf, owner); leaf.view = view; document.body.appendChild(view.contentEl); h.raw.workspace.getLeavesOfType.mockReturnValue([leaf]);
  const task = await owner.repo.create('Test task'); if (text) await owner.saveModule(task.id, 'Description', text);
  owner.selectedTaskId = task.id; view.tab = 'Task'; view.module = 'Description'; view.editingModule = 'Description'; await view.render(); await flush();
  const field = view.contentEl.querySelector<HTMLTextAreaElement>('textarea[aria-label="Description"]')!;
  const paste = (files: File[] | null, plain = '') => { const event = new Event('paste', { bubbles: true, cancelable: true }); if (files) Object.assign(event, { clipboardData: { files, getData: () => plain } }); field.dispatchEvent(event); return event; };
  const note = () => h.texts.get(owner.repo.taskFile(task.id)!.path)!;
  return { h, owner, view, task, field, paste, note };
}
const NAME = 'Pasted image 20261224090507';

describe('pasting a picture into the description in the side panel', () => {
  it('saves it as an attachment of the task note and embeds it at the cursor', async () => {
    const s = await editing('Before after'); s.field.setSelectionRange(7, 7); const event = s.paste([picture()]); await flush();
    expect(event.defaultPrevented).toBe(true); expect(s.h.raw.fileManager.getAvailablePathForAttachment).toHaveBeenCalledWith(`${NAME}.png`, s.owner.repo.taskFile(s.task.id)!.path);
    expect(s.h.raw.vault.createBinary).toHaveBeenCalledExactlyOnceWith(`Attachments/${NAME}.png`, expect.any(ArrayBuffer));
    expect(s.field.value).toBe(`Before ![[Attachments/${NAME}.png]]\nafter`); expect(s.note()).toContain(`Before ![[Attachments/${NAME}.png]]\nafter`);
  });
  it('replaces the selection, takes several pictures in order and names each by its kind', async () => {
    const s = await editing('Old'); s.field.setSelectionRange(0, 3); s.paste([picture(), picture(), picture('image/svg+xml'), picture('application/pdf')]); await flush();
    expect(s.field.value).toBe(`![[Attachments/${NAME}.png]]\n![[Attachments/${NAME} 1.png]]\n![[Attachments/${NAME}.svg]]\n`);
  });
  it('does not double the mark when Obsidian already writes the link as an embed', async () => {
    const s = await editing(); s.h.raw.fileManager.generateMarkdownLink.mockReturnValueOnce('![](Attachments/a.png)'); s.paste([picture()]); await flush(); expect(s.field.value).toBe('![](Attachments/a.png)\n');
  });
  it('leaves text, text with a picture of itself, other files and an empty clipboard to the field', async () => {
    const s = await editing(); for (const event of [s.paste([]), s.paste([picture()], 'Cells'), s.paste([picture('application/pdf')]), s.paste(null)]) expect(event.defaultPrevented).toBe(false);
    await flush(); expect(s.h.raw.vault.createBinary).not.toHaveBeenCalled(); expect(s.field.value).toBe('');
  });
  it('keeps the picture when the field is left while it is still being saved', async () => {
    const s = await editing('Text'); let finish = () => {}; const create = s.h.raw.vault.createBinary.getMockImplementation()!;
    s.h.raw.vault.createBinary.mockImplementationOnce(async (path: string, data: ArrayBuffer) => { await new Promise<void>(done => { finish = done; }); return create(path, data); });
    s.paste([picture()]); await flush(); s.field.blur(); await flush(); finish(); await flush();
    expect(s.note()).toContain(`Text![[Attachments/${NAME}.png]]`); expect(s.view.contentEl.querySelector('textarea')).toBeNull();
  });
  it('reports a picture that cannot be saved and leaves the text alone', async () => {
    const s = await editing('Text'); s.h.raw.vault.createBinary.mockRejectedValueOnce(new Error('Disk full')); s.paste([picture()]); await flush();
    expect(Notice.instances.at(-1)?.message).toContain('Disk full'); expect(s.field.value).toBe('Text'); expect(s.note()).toContain('Text');
    s.paste([picture()]); await flush(); expect(s.field.value).toContain('![[');
  });
});
