// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Notice, Platform } from './__mocks__/obsidian';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { notify } from '../notice';
import { report } from '../service';

installObsidianDom();
const last = () => Notice.instances.at(-1)! as unknown as { message: DocumentFragment; duration?: number; hide(): void };
const part = (name: string) => last().message.querySelector(`.organized-notice > .organized-notice-${name}`);

describe('notices', () => {
  beforeEach(() => { Notice.instances.length = 0; });

  it('shows a title alone, without an empty detail line or a button', () => {
    notify('Nothing changed').update('ignored');
    expect(part('title')?.textContent).toBe('Nothing changed'); expect(part('detail')).toBeNull(); expect(part('undo')).toBeNull(); expect(last().duration).toBeUndefined();
  });
  it('shows a detail line long enough to be read, unless told how long', () => {
    notify('Title', 'Detail'); expect(part('detail')?.textContent).toBe('Detail'); expect(last().duration).toBe(8000);
    notify('Title', 'Detail', { duration: 0 }); expect(last().duration).toBe(0);
  });
  it('offers Undo only when there is something to take back', () => {
    const undo = vi.fn(); notify('Title', 'Detail', { undo }); (part('undo') as HTMLButtonElement).click(); expect(undo).toHaveBeenCalledOnce();
  });
  it('changes the detail line while work goes on, and goes away', () => {
    const shown = notify('Working…', '0 of 2', { duration: 0 }); const hide = vi.spyOn(last(), 'hide');
    shown.update('1 of 2'); expect(part('title')?.textContent).toBe('Working…'); expect(part('detail')?.textContent).toBe('1 of 2');
    shown.hide(); expect(hide).toHaveBeenCalledOnce();
  });
  it('gives an error the same shape', () => {
    report(new Error('Disk full')); expect(part('title')?.textContent).toBe('Organized could not do this'); expect(part('detail')?.textContent).toBe('Disk full'); expect(last().duration).toBe(10000);
  });
  // Obsidian 1.16 draws a notice natively on phones only when it is plain text with its own buttons; ours stayed in the page, half covered by the note while the panel was open.
  describe('on a phone', () => {
    const shown = () => Notice.instances.at(-1)! as unknown as { message: string; duration?: number; buttons: { label: string; run: () => void }[]; hide(): void };
    beforeEach(() => { Platform.isPhone = true; });
    afterEach(() => { Platform.isPhone = false; });

    it('is plain text without elements of our own', () => {
      notify('Nothing changed').update('ignored'); expect(shown().message).toBe('Nothing changed'); expect(shown().buttons).toEqual([]);
      notify('Title', 'Detail'); expect(shown().message).toBe('Title\nDetail'); expect(shown().duration).toBe(8000);
    });
    it("offers Undo with Obsidian's own button", () => {
      const undo = vi.fn(); notify('Title', 'Detail', { undo }); expect(shown().buttons.map(b => b.label)).toEqual(['Undo']); shown().buttons[0].run(); expect(undo).toHaveBeenCalledOnce();
    });
    it('changes in place and goes away', () => {
      const notice = notify('Working…', '0 of 2', { duration: 0 }); const hide = vi.spyOn(shown(), 'hide');
      notice.update('1 of 2'); expect(shown().message).toBe('Working…\n1 of 2'); notice.hide(); expect(hide).toHaveBeenCalledOnce();
    });
    it('keeps a working Undo in an Obsidian without buttons of its own', () => {
      const proto = Notice.prototype as unknown as { addButton?: unknown }; const original = proto.addButton; delete proto.addButton;
      try { const undo = vi.fn(); notify('Title', 'Detail', { undo }); (part('undo') as HTMLButtonElement).click(); expect(undo).toHaveBeenCalledOnce(); }
      finally { proto.addButton = original; }
    });
  });
  it('is the only way the plugin shows a notice', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.ts') && !file.startsWith('tests'));
    expect(files).toContain('service.ts'); expect(files.filter(file => /new Notice\(|organized-notice/.test(readFileSync(`src/${file}`, 'utf8')))).toEqual(['notice.ts']);
  });
});
