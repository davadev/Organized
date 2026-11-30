// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { harness } from './harness';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { addDays, localDate } from '../model';
import { parseTasks, sortAll } from '../codec';

installObsidianDom();
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const today = () => localDate(); const ago = (n: number) => addDays(today(), -n);
const note = (date: string) => `Daily/${date}.md`;
const line = (marker: string, title: string, id: string) => `- [${marker}] ${title} <!--organized:${id}-->`;

describe('sortAll', () => {
  const priorities = new Map([['aaaaaaaa', 'low' as const], ['bbbbbbbb', 'high' as const], ['cccccccc', 'medium' as const]]);
  const text = [line(' ', 'Low', 'aaaaaaaa'), line(' ', 'High', 'bbbbbbbb'), line(' ', 'Medium', 'cccccccc')].join('\n');
  it('orders every list of a note, so a note filled in one go is ordered like one sorted by hand', () => {
    expect(parseTasks(sortAll(text, 'list', priorities)).map(t => t.title)).toEqual(['High', 'Medium', 'Low']);
    // Each heading section is ordered on its own; nested lists too.
    const nested = `# A\n${text}\n\n# B\n${line(' ', 'Low', 'dddddddd')}\n${line(' ', 'High', 'eeeeeeee')}\n\t${line(' ', 'Low', 'ffffffff')}\n\t${line(' ', 'High', 'gggggggg')}`;
    const rank = new Map([...priorities, ['eeeeeeee', 'high' as const], ['gggggggg', 'high' as const], ['ffffffff', 'low' as const], ['dddddddd', 'low' as const]]);
    expect(parseTasks(sortAll(nested, 'section', rank)).map(t => t.title)).toEqual(['High', 'Medium', 'Low', 'High', 'High', 'Low', 'Low']);
  });
  it('treats "first" like a list, never moves one task to the top, and leaves "none" and text without tasks alone', () => {
    expect(parseTasks(sortAll(text, 'first', priorities)).map(t => t.title)).toEqual(['High', 'Medium', 'Low']);
    expect(sortAll(text, 'none', priorities)).toBe(text); expect(sortAll('Just text', 'list', priorities)).toBe('Just text');
    expect(sortAll(sortAll(text, 'list', priorities), 'list', priorities)).toBe(sortAll(text, 'list', priorities));
  });
});

describe('a new daily note', () => {
  async function setup() {
    const h = harness(); const low = await h.repo.create('Low one'); const high = await h.repo.create('High one'); const run = await h.repo.create('Running one');
    await h.repo.update(low.id, t => ({ ...t, priority: 'low' })); await h.repo.update(high.id, t => ({ ...t, priority: 'high' })); await h.service.status(run.id, 'in_progress');
    return { h, low, high, run };
  }
  it('is ordered after the unfinished tasks of yesterday are carried into it', async () => {
    const { h, low, high, run } = await setup();
    await h.add(note(ago(1)), [line(' ', 'Low one', low.id), line(' ', 'High one', high.id), line('/', 'Running one', run.id)].join('\n'));
    const file: any = await h.add(note(today()), ''); await h.service.onDailyCreated(file);
    expect(parseTasks(h.texts.get(file.path)!).map(t => t.title)).toEqual(['Running one', 'High one', 'Low one']);
  });
  it('is ordered after tasks scheduled for the day are added', async () => {
    const { h, low, high } = await setup();
    await h.repo.update(low.id, t => ({ ...t, scheduled_dates: [today()] })); await h.repo.update(high.id, t => ({ ...t, scheduled_dates: [today()] }));
    const file: any = await h.add(note(today()), ''); await h.service.onDailyCreated(file);
    expect(parseTasks(h.texts.get(file.path)!).map(t => t.title)).toEqual(['High one', 'Low one']);
  });
  it('carries a task in progress to the next day by itself, still in progress and first in the list', async () => {
    const { h, high, run } = await setup();
    await h.add(note(ago(1)), [line(' ', 'High one', high.id), line('/', 'Running one', run.id)].join('\n'));
    const file: any = await h.add(note(today()), ''); await h.service.reconcile(file);
    expect(parseTasks(h.texts.get(file.path)!).map(t => [t.marker, t.title])).toEqual([['/', 'Running one'], [' ', 'High one']]);
    expect((await h.repo.read(run.id)).status).toBe('in_progress'); expect(h.texts.get(note(ago(1)))).toContain('[>] Running one');
  });
  it('is left in the order it has when "No automatic sorting" is chosen', async () => {
    const { h, low, high } = await setup(); h.setSettings({ sortScope: 'none' });
    await h.add(note(ago(1)), [line(' ', 'Low one', low.id), line(' ', 'High one', high.id)].join('\n'));
    const file: any = await h.add(note(today()), ''); await h.service.onDailyCreated(file);
    expect(parseTasks(h.texts.get(file.path)!).map(t => t.title)).toEqual(['Low one', 'High one']);
  });
  it('keeps what the person wrote: only the todos move, not text around them, and a note nothing was carried into is not rewritten', async () => {
    const { h, low, high } = await setup();
    const file: any = await h.add(note(today()), `Intro\n${line(' ', 'Low one', low.id)}\n${line(' ', 'High one', high.id)}`);
    await h.service.reconcile(file); expect(h.texts.get(file.path)).toBe(`Intro\n${line(' ', 'Low one', low.id)}\n${line(' ', 'High one', high.id)}`);
  });
  it('still gets its tasks when ordering fails', async () => {
    const { h, low, high } = await setup();
    await h.add(note(ago(1)), [line(' ', 'Low one', low.id), line(' ', 'High one', high.id)].join('\n'));
    const file: any = await h.add(note(today()), ''); const write = h.repo.write.bind(h.repo); let calls = 0;
    vi.spyOn(h.repo, 'write').mockImplementation((f, before, after) => { if (f.path === file.path && ++calls > 2) return Promise.reject(new Error('changed concurrently')); return write(f, before, after); });
    await h.service.onDailyCreated(file); expect(parseTasks(h.texts.get(file.path)!).map(t => t.title).sort()).toEqual(['High one', 'Low one']);
  });
});
