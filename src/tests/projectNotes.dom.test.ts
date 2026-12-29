// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import Organized from '../main';
import { installObsidianDom } from './__mocks__/obsidianDom';
import { Notice } from './__mocks__/obsidian';
import { harness } from './harness';
import { parseTasks } from '../codec';
import { KEPT_HEADING, ProjectRow, rebuildProject } from '../projectNotes';

installObsidianDom();
const flush = async () => { for (let i = 0; i < 100; i++) await Promise.resolve(); };
async function loaded() {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval", "Date"] }); const h = harness(); const plugin = new Organized(h.app, { id: "organized", name: "Organized", author: "davadev", version: "0.0.0", minAppVersion: "1.7.2", description: "", isDesktopOnly: false }) as any; await plugin.onload();
  return { h, plugin };
}
const said = (n: Notice) => n.text;

const row = (id: string, section = 'Open', over: Partial<ProjectRow> = {}): ProjectRow => ({ id, marker: ' ', title: `Task ${id}`, section, parent: null, ...over });
const line = (id: string, marker = ' ') => `- [${marker}] Task ${id} <!--organized:${id}-->`;
const FRONT = '---\norganized_type: project\norganized_start: 2026-01-02\n---\n';
const A = 'aaaaaaaa01'; const B = 'bbbbbbbb01'; const C = 'cccccccc01'; const X = 'xxxxxxxx01';
const build = (text: string, rows: ProjectRow[]) => { const result = rebuildProject(text, rows, '\t', '2026-12-24'); expect(rebuildProject(result, rows, '\t', '2026-12-24')).toBe(result); return result; };

describe('rebuilding a project note from its tasks', () => {
  it('writes an empty note as a full board', () => {
    expect(build('', [row(A), row(B, 'Canceled', { marker: '-' })])).toBe(`---\norganized_type: project\norganized_start: 2026-12-24\n---\n\n## Open\n\n${line(A)}\n\n## In progress\n\n## Ongoing\n\n## Done\n\n## Canceled\n\n${line(B, '-')}\n`);
  });
  it('lists doubled and misplaced tasks once, under their status, and keeps every word of the person', () => {
    const old = `${FRONT}# Site\n\nWhy we do this.\n\n## Open\n\n${line(A)}\n\t- call before noon\n\n${line(A)}\n${line(X)}\n- [ ] plain idea\n\t- detail\n\nLoose words\n\n## open\n\n${line(B)}\n\n## Done\n\n- [x] retired\n\n### Detail\n\nmore\n\n## Meetings\n\nWith Ana\n`;
    const result = build(old, [row(A, 'Done', { marker: 'x' }), row(B), row(C)]);
    expect(result).toBe(`${FRONT}\n# Site\n\nWhy we do this.\n\n## Open\n\n${line(B)}\n${line(C)}\n- [ ] plain idea\n\t- detail\n\n## In progress\n\n## Ongoing\n\n## Done\n\n${line(A, 'x')}\n\t- call before noon\n- [x] retired\n\n## ${KEPT_HEADING}\n\n${line(X)}\n\nLoose words\n\n### Detail\n\nmore\n\n## Meetings\n\nWith Ana\n`);
  });
  it('nests a subtask under its parent only when both share a heading, and survives parents in a circle', () => {
    const result = build('', [row(B, 'Open', { parent: A }), row(A), row(C, 'Done', { parent: A, marker: 'x' })]);
    expect(result).toContain(`${line(A)}\n\t${line(B)}\n`); expect(result).toContain(`## Done\n\n${line(C, 'x')}`);
    expect(parseTasks(build('', [row(A, 'Open', { parent: B }), row(B, 'Open', { parent: A })]))).toHaveLength(2);
    expect(build('', [row(A, 'Open', { parent: X })])).toContain(line(A));
  });
  it('keeps nested notes with each copy of the task they were under', () => {
    const result = build(`${FRONT}\n## Open\n\n${line(A)}\n  - one\n  ${line(B)}\n    - of b\n  - two\n`, [row(A), row(B, 'Open', { parent: A })]);
    expect(result).toContain(`${line(A)}\n\t- one\n\t- two\n\t${line(B)}\n\t\t- of b\n`);
  });
  it('keeps readable properties as written and repairs the marker and start date', () => {
    const result = build('---\n# mine\ntags:\n  - web\norganized_type: old\norganized_start:\n  - no\norganized_color: "#3b82f6"\n---\n', [row(A)]);
    expect(result).toContain('````yaml\norganized_type: old\norganized_start:\n  - no\n````');
    expect(result.startsWith('---\norganized_type: project\n# mine\ntags:\n  - web\norganized_color: "#3b82f6"\norganized_start: 2026-12-24\n---\n')).toBe(true);
  });
  it('picks colour, budgets and start out of properties that cannot be read, and keeps their text', () => {
    const broken = 'organized_type: project\norganized_color: "#3b82f6"\norganized_color: "#22c55e"\norganized_budget: 12\norganized_budget_daily: lots\norganized_start: 2026-01-02\nbad: [';
    const result = rebuildProject(`---\n${broken}\n---\n`, [row(A)], '\t', '2026-12-24');
    expect(result.startsWith('---\norganized_type: project\norganized_start: 2026-01-02\norganized_color: "#3b82f6"\norganized_budget: 12\n---\n')).toBe(true);
    expect(result).toContain(`## ${KEPT_HEADING}\n\n\`\`\`\`yaml\n${broken}\n\`\`\`\``);
    expect(rebuildProject('---\nbad: [\n---\n', [row(A)], '\t', '2026-12-24').startsWith('---\norganized_type: project\norganized_start: 2026-12-24\n---\n')).toBe(true);
  });
  it('reads properties whose closing line a sync lost, and a second block of them', () => {
    const lost = build(`---\norganized_type: project\norganized_start: 2026-01-02\n\n## Open\n\n${line(A)}\n`, [row(A)]); expect(lost.startsWith(`${FRONT}\n## Open\n\n${line(A)}\n`)).toBe(true);
    const twice = build(`${FRONT}${FRONT}\n## Open\n\n${line(A)}\n`, [row(A)]); expect(parseTasks(twice).filter(t => t.id === A)).toHaveLength(1);
  });
  it('takes a todo left indented under nothing for a copy of its task, but not one in a code block', () => {
    const code = `~~~\n${line(A)}\n\`\`\`\n~~~`; const result = build(`${FRONT}Words\n\n${code}\n\n## Open\n\n\t\t${line(A)}\n\n  - [ ] mine\n    ${line(B)}\n    - deep\n`, [row(A), row(B)]);
    expect(result).toBe(`${FRONT}\nWords\n\n${code}\n\n## Open\n\n${line(A)}\n${line(B)}\n- [ ] mine\n  - deep\n\n## In progress\n\n## Ongoing\n\n## Done\n`);
  });
  it('keeps the nesting of a list that mixes tabs and spaces', () => {
    expect(build('## Open\n\n  - [ ] mine\n\t- tabbed\n', [row(A)])).toContain(`${line(A)}\n- [ ] mine\n  - tabbed\n`);
  });
  it('keeps Windows line ends', () => {
    expect(build(`${FRONT}\n## Open\n`.replace(/\n/g, '\r\n'), [row(A)])).toContain(`## Open\r\n\r\n${line(A)}\r\n`);
  });
  it.each([
    ['a line that starts with inline code in triple backticks', '```npm i``` first'], ['a code block closed by the end of its list item', '- step\n  ```\n  npm i'], ['a line in a code block that looks like the start of another', '```a\n```b\n```'],
  ])('is not put off by %s', (_name, words) => {
    const result = build(`${FRONT}${words}\n\n## Open\n\n${line(A)}\n${line(A)}\n`, [row(A)]); expect(result.startsWith(`${FRONT}\n${words}\n\n## Open\n\n${line(A)}\n`)).toBe(true);
  });
  it('resolves the blocks a sync leaves for a note edited on two devices, keeping the words of both sides once', () => {
    const both = (ours: string, theirs: string) => `<<<<<<< LOCAL\n${ours}=======\n${theirs}>>>>>>> REMOTE\n`;
    const old = `${FRONT}${both('Goal\nfrom phone\n', 'Goal\nfrom desk\n')}\n## Open\n\n${both(`${line(A)}\n${line(B)}\n`, `${line(A, '/')}\n- [ ] idea\n`)}\n## Done\n\n${both('Same\n', 'Same\n')}\n${both('```\na\n```\n', '```\nb\n```\n')}`;
    expect(build(old, [row(A, 'In progress', { marker: '/' }), row(B)])).toBe(`${FRONT}\nGoal\nfrom phone\nfrom desk\n\n## Open\n\n${line(B)}\n- [ ] idea\n\n## In progress\n\n${line(A, '/')}\n\n## Ongoing\n\n## Done\n\n## ${KEPT_HEADING}\n\nSame\n\n\`\`\`\na\n\`\`\`\n\`\`\`\nb\n\`\`\`\n`);
    // The whole note in one block, properties included.
    const whole = `${FRONT}\n## Open\n\n${line(A)}\n`; expect(parseTasks(build(both(whole, `${whole}${line(A, 'x')}\n`), [row(A)]))).toHaveLength(1);
  });
  it('knows ids in every form older versions wrote', () => {
    const id = 'Old_Task-01'; expect(parseTasks(build(`${FRONT}\n## Open\n\n${line(id)}\n${line(id)}\n`, [row(id)])).filter(t => t.id === id)).toHaveLength(1);
  });
  it.each([['an unclosed code block', '```\nunclosed'], ['an unclosed comment', '<!-- unclosed']])('puts the board alone and the old text below it as code when %s would swallow the list', (_name, words) => {
    const old = `${words}\n\n${line(A)}\n`; const result = build(old, [row(A), row(B, 'Open', { parent: A }), row(C, 'Canceled')]);
    expect(result).toContain(`## Open\n\n${line(A)}\n\t${line(B)}\n\n## In progress`); expect(result).toContain(`## Canceled\n\n${line(C)}\n\n## ${KEPT_HEADING}\n\n`); expect(result).toContain(`\n${old}`); expect(rebuildProject(old, [row(A)], '\t')).not.toContain('## Canceled');
  });
  it('writes a title that runs over lines or carries another task\'s hidden link as one todo, and says when it cannot', () => {
    expect(build('', [row(A, 'Open', { title: `Two\nlines <!--organized:${B}-->` })])).toContain(`- [ ] Two lines <!--organized:${A}-->`);
    expect(() => rebuildProject('', [row('short')], '\t')).toThrow('cannot be written');
  });
});

describe('what a rebuild must leave alone', () => {
  const head = '---\norganized_type: project\norganized_start: 2026-01-02\n---\n'; const id = 'aaaaaaaa01'; const task = `- [ ] T <!--organized:${id}-->`;
  it('a todo nested under a task stays a todo, whatever its indentation is mixed with', () => {
    for (const [lead, inner] of [['', '\t'], ['', '    '], ['  ', '      ']]) {
      const text = `${head}\n## Open\n\n${lead}${task}\n${lead}  a note\n\n${inner}- [ ] Other <!--organized:xxxxxxxx01-->\n${inner}- [ ] plain\nlazy\n`; const result = rebuildProject(text, [row(id)], '\t', '2026-12-24');
      expect(parseTasks(result).map(t => t.title), JSON.stringify(result)).toEqual([`Task ${id}`, 'Other', 'plain']); expect(rebuildProject(result, [row(id)], '\t', '2026-12-24')).toBe(result);
    }
  });
  it('quoted property names, a list under a rule and paragraphs inside a property', () => {
    const quoted = rebuildProject(`---\n"organized_type": project\n'organized_start': 2026-01-02\n---\n`, [], '\t', '2026-12-24'); expect(quoted.match(/organized_type/g)).toHaveLength(1); expect(quoted.match(/organized_start/g)).toHaveLength(1);
    const list = rebuildProject('---\n- one\n- two\n\nwords\n', [], '\t', '2026-12-24'); expect(list.startsWith('---\norganized_type: project\norganized_start: 2026-12-24\n---\n')).toBe(true); expect(list).toContain('- one\n- two');
    expect(rebuildProject(head.replace('---\norg', '---\n\ngoal: |\n  one\n\n  two\norg'), [], '\t', '2026-12-24')).toContain('---\ngoal: |\n  one\n\n  two\norganized_type');
  });
  it('a detail both sides of a sync conflict have stays under each of their own lines, a linked todo only once', () => {
    const linked = '\t- [ ] L <!--organized:xxxxxxxx01-->'; const text = `${head}\n<<<<<<< LOCAL\n- idea a\n\t- call Ana\n${linked}\n- same\n\t- once\n=======\n- idea b\n\t- call Ana\n${linked}\n- same\n\t- once\n>>>>>>> REMOTE\n`; const result = rebuildProject(text, [], '\t', '2026-12-24');
    expect(result).toContain('- idea b\n\t- call Ana'); expect(result.match(/call Ana/g)).toHaveLength(2); expect(result.match(/xxxxxxxx01/g)).toHaveLength(1); expect(result.match(/once/g)).toHaveLength(1);
  });
});
describe('the rebuild on a vault', () => {
  it('rebuilds projects with open tasks, creates missing notes, backs up first and can be undone', async () => {
    const h = harness(); const { repo, service, texts } = h;
    const parent = await repo.create('Parent'); const child = await repo.create('Child'); const done = await repo.create('Finished'); const other = await repo.create('Other');
    for (const task of [parent, child]) await service.projects(task.id, ['P/Site.md', 'P/Gone.md']);
    await service.projects(done.id, ['P/Site.md', 'P/Closed.md']); await repo.update(done.id, t => ({ ...t, status: 'completed' }));
    await repo.update(parent.id, t => ({ ...t, subtasks: [repo.linkOf(repo.taskFile(child.id)!)] })); await repo.update(other.id, t => ({ ...t, projects: [repo.taskFile(done.id)!.path], subtasks: [repo.linkOf(repo.taskFile(child.id)!)] }));
    const messy = texts.get('P/Site.md')! + texts.get('P/Site.md')!.replace(/^---[\s\S]*?---\n/, ''); texts.set('P/Site.md', messy); const closed = texts.get('P/Closed.md')!; const record = texts.get(repo.taskFile(done.id)!.path)!;
    await repo.trashNote(repo.file('P/Gone.md')!);
    const backup = vi.fn(async () => 'backup'); const result = await service.rebuildProjects(backup);
    expect(backup).toHaveBeenCalledWith([{ path: 'P/Site.md', before: messy }, { path: 'P/Closed.md', before: closed }]); expect(result.created).toEqual(['P/Gone.md']); expect(result.failed).toEqual([`${repo.taskFile(done.id)!.path} (it is the note of a task)`]); expect(result.rebuilt).toBe(3);
    const site = parseTasks(texts.get('P/Site.md')!); expect(site.map(t => [t.id, t.section.at(-1)!.text])).toEqual([[parent.id, 'Open'], [child.id, 'Open'], [done.id, 'Done']]); expect(site[1].parent).toBe(site[0].line);
    expect(parseTasks(texts.get('P/Closed.md')!)[0]).toMatchObject({ id: done.id, marker: 'x' }); expect(texts.get(repo.taskFile(done.id)!.path)).toBe(record);
    service.summarize(result.changes, 'x'); await service.undo(); expect(texts.get('P/Site.md')).toBe(messy);
  });
  it('leaves a note it cannot write or rebuild, writes nothing when the backup fails, and is quiet when all is well', async () => {
    const h = harness(); const { repo, service, texts } = h; const task = await repo.create('One'); await service.projects(task.id, ['P/Site.md']); const backup = vi.fn(async () => 'backup');
    await service.rebuildProjects(backup); backup.mockClear(); expect(await service.rebuildProjects(backup)).toEqual({ changes: [], rebuilt: 0, created: [], failed: [], unlinked: [] }); expect(backup).not.toHaveBeenCalled();
    const good = texts.get('P/Site.md')!; const messy = good + good.slice(good.indexOf('## Open')); texts.set('P/Site.md', messy);
    await expect(service.rebuildProjects(async () => { throw new Error('full'); })).rejects.toThrow('full'); expect(texts.get('P/Site.md')).toBe(messy);
    expect((await service.rebuildProjects(async () => { texts.set('P/Site.md', `${messy}typed`); return ''; })).failed).toEqual(['P/Site.md (P/Site.md changed concurrently; preserved. Retry the action.)']); expect(texts.get('P/Site.md')).toBe(`${messy}typed`);
  });
  it('rebuilds a project note kept in the task folder, and does not bring back the note of a finished project', async () => {
    const h = harness(); const { repo, service, texts } = h; const task = await repo.create('One'); await h.add('Tasks/Loose.md', 'mine'); await repo.update(task.id, t => ({ ...t, projects: ['Tasks/Loose.md', 'P/Lost.md'], status: 'completed' }));
    const result = await service.rebuildProjects(async () => ''); expect(result).toMatchObject({ rebuilt: 1, created: [], failed: [] }); expect(texts.get('Tasks/Loose.md')).toContain(`- [x] One <!--organized:${task.id}-->`);
  });
  it('finds a note whose name is spelled differently from the link, corrects the link, and names notes no task links to', async () => {
    const h = harness(); const { repo, service, texts } = h; const task = await repo.create('One'); const stuck = await repo.create('Two'); const real = 'P/Pr\u030ci\u0301prava.md'; await h.add(real, 'mine'); await h.add('P/A.md', ''); await h.add('P/a.md', '');
    await h.add('P/Alone.md', `${FRONT}${line(A)}\n`); await h.add('P/Empty.md', FRONT);
    await repo.update(task.id, t => ({ ...t, projects: ['P/p\u0159\u00edprava.md', real] })); await repo.update(stuck.id, t => ({ ...t, projects: ['p/PR\u030cI\u0301PRAVA.md'] })); const before = texts.get(repo.taskFile(task.id)!.path)!;
    const update = repo.update.bind(repo); vi.spyOn(repo, 'update').mockImplementation(async (id, change) => { if (id === stuck.id) throw 'locked'; return update(id, change); });
    const result = await service.rebuildProjects(async () => ''); expect(result).toMatchObject({ rebuilt: 1, created: [], failed: ['Two (locked)'], unlinked: ['P/Alone.md'] });
    expect((await repo.read(task.id)).projects).toEqual([real]); expect(parseTasks(texts.get(real)!)).toHaveLength(2);
    await service.undo(result.changes); expect(texts.get(repo.taskFile(task.id)!.path)).toBe(before); expect(texts.get(real)).toBe('mine');
  });
});
describe('the command', () => {
  it('asks first, rebuilds, says what it did, and reports what it left', async () => {
    const { h, plugin } = await loaded(); const task = await h.repo.create('One'); await h.service.projects(task.id, ['P/Site.md', 'P/Gone.md', 'P/Third.md']); const last = () => said(Notice.instances.at(-1)!);
    const run = () => { void plugin.rebuildProjects(); }; const ask = vi.spyOn(plugin, 'confirm').mockResolvedValue(false);
    const messy = `${h.texts.get('P/Site.md')!}\n- [ ] One <!--organized:${task.id}-->\n`; h.texts.set('P/Site.md', messy); run(); await flush(); expect(ask).toHaveBeenCalledOnce(); expect(h.texts.get('P/Site.md')).toBe(messy);
    ask.mockResolvedValue(true); await plugin.rebuildProjects(); expect(last()).toContain('note-backups'); expect(parseTasks(h.texts.get('P/Site.md')!)).toHaveLength(1);
    await plugin.rebuildProjects(); expect(last()).toContain('already matches');
    await h.repo.trashNote(h.repo.file('P/Gone.md')!); await plugin.rebuildProjects(); expect(last()).toContain('1 project note rebuilt (1 newly created).'); expect(last()).not.toContain('note-backups'); expect(plugin.settings.knownProjects).toContain('P/Gone.md');
    h.texts.set('P/Site.md', messy); h.texts.set('P/Gone.md', messy); const write = h.service.edit.bind(plugin.service); h.texts.set('P/Third.md', messy); const edit = vi.spyOn(plugin.service, 'edit').mockImplementation(async (...args: any[]) => { if (args[0].path === 'P/Third.md') throw new Error('locked'); return (write as any)(...args); });
    await h.add('P/Alone.md', `${FRONT}${line(A)}\n`); await plugin.rebuildProjects(); expect(last()).toContain('2 project notes rebuilt.'); expect(last()).toContain('Left as they were: P/Third.md (locked).'); expect(last()).toContain('No task links to: P/Alone.md.');
    await plugin.rebuildProjects(); expect(last()).toContain('Project notes checked'); edit.mockRestore(); await plugin.rebuildProjects(); await plugin.rebuildProjects(); expect(last()).toContain('already matches its tasks. No task links to: P/Alone.md.');
    ask.mockClear(); plugin.safety.writable = false; await plugin.rebuildProjects(); expect(ask).not.toHaveBeenCalled(); expect(last()).toContain('read-only');
  });
});
