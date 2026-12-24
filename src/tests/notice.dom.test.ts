// @vitest-environment happy-dom
import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Notice } from './__mocks__/obsidian';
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
  it('is the only way the plugin shows a notice', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.ts') && !file.startsWith('tests'));
    expect(files).toContain('service.ts'); expect(files.filter(file => /new Notice\(|organized-notice/.test(readFileSync(`src/${file}`, 'utf8')))).toEqual(['notice.ts']);
  });
});
