import { childBase, ID, parseTasks, PROJECT_ONGOING, PROJECT_SECTIONS, TaskLine } from "./codec";
import { validColor } from "./colors";
import { localDate, Section, validDate } from "./model";
import { BUDGET_KEYS, budgetSeconds, COLOR_KEY, hasStart, PROJECT_KEY, splitNote, START_KEY } from "./repository";

/** One task as a rebuilt project note shows it. `parent` is the task it is a subtask of, when there is one. */
export interface ProjectRow { id: string; marker: string; title: string; section: string; parent: string | null }
/** Where a rebuilt note keeps what stood under a status heading and belongs to no task of the project. */
export const KEPT_HEADING = "Kept from the old note";

const BOARD = [PROJECT_SECTIONS.open, PROJECT_SECTIONS.in_progress, PROJECT_ONGOING, PROJECT_SECTIONS.completed, PROJECT_SECTIONS.canceled] as const;
/** A title as one line of a list, without a hidden link of another task that a merge glued to it. */
const titleOf = (row: ProjectRow): string => row.title.replace(ID, " ").replace(/\s+/g, " ").trim();
/** The board heading a heading's text stands for, in any case; undefined for a heading of the person's own. */
const boardName = (text: string): string | undefined => [...BOARD, KEPT_HEADING].find(name => name.toLowerCase() === text.toLowerCase());
const indent = (raw: string): number => /^\s*/.exec(raw)![0].replace(/\t/g, "    ").length;
/** Where the block of the todo on `at` ends: everything indented deeper, also past blank lines. */
function ownEnd(lines: string[], at: number): number {
  let end = at + 1;
  for (let i = at + 1; i < lines.length; i++) { if (!lines[i].trim()) continue; if (indent(lines[i]) <= indent(lines[at])) break; end = i + 1; }
  return end;
}
const trimmed = (lines: string[]): string[] => lines.join("\n").replace(/^(?:[ \t]*\n)+/, "").trimEnd().split("\n").filter((line, i, all) => all.length > 1 || line.trim());

/** Blocks of lines moved to the indentation `base`, without blank edges. */
const placed = (blocks: string[][] = [], base: string): string[] => blocks.map(trimmed).filter(block => block.length).flatMap(block => {
  const lead = /^\s*/.exec(block[0])![0];
  // Rows indented with the same characters keep the rest as it is; tabs mixed with spaces are measured instead.
  return block.map(row => base + (row.startsWith(lead) ? row.slice(lead.length) : " ".repeat(Math.max(0, indent(row) - indent(block[0]))) + row.trimStart()));
});
/** What was nested under the todo line `old`, moved under its new line `line`. Its own depth is kept when setting it to the usual one would make text of a todo in it. */
function nestedUnder(blocks: { old: string; rows: string[] }[] = [], line: string, inner: string): string[] {
  const todos = (rows: string[]) => parseTasks(rows.join("\n")).length;
  return blocks.flatMap(({ old, rows }) => {
    const lead = /^\s*/.exec(old)![0]; const as = trimmed(rows).map(row => row.startsWith(lead) ? row.slice(lead.length) : row); const moved = placed([rows], inner); const base = /^\s*/.exec(line)![0];
    return todos([line.trimStart(), ...moved.map(row => row.slice(base.length))]) < todos([old.trimStart(), ...as]) ? as.map(row => row && base + row) : moved;
  });
}
/**
 * Linked todo lines by line number: what Markdown reads as todos, and lines a sync left indented under nothing (code to Markdown, but still a copy of their task). Fenced code is left out.
 */
function linkedLines(lines: string[], tasks: TaskLine[]): Map<number, string> {
  const found = new Map<number, string>(); let fence: string | null = null;
  lines.forEach((line, i) => {
    if (fence !== null) { const close = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1]; if (close?.startsWith(fence)) fence = null; return; }
    fence = /^\s*(`{3,}(?!.*`)|~{3,})/.exec(line)?.[1] ?? null;
    const ids = /^\s*(?:[-+*]|\d+[.)]) \[[^\]]\] /.test(line) ? [...line.matchAll(ID)] : [];
    if (ids.length === 1) found.set(i, ids[0][1]);
  });
  for (const task of tasks) if (task.id) found.set(task.line, task.id);
  return new Map([...found].sort(([a], [b]) => a - b));
}
/** The properties of the rebuilt note, as they were written. Properties that cannot be read or used are returned as `broken`; the colour, budgets and start date are picked out of them. */
function properties(raw: string, today: string): { lines: string[]; broken: string } {
  let lines: string[]; let broken: string;
  try {
    const read = splitNote(`---\n${raw}\n---\n`).frontmatter; const drop = new Set<string>();
    if (read[PROJECT_KEY] !== "project") drop.add(PROJECT_KEY);
    if (!hasStart(read[START_KEY])) drop.add(START_KEY);
    let skipping = false; lines = []; const dropped: string[] = [];
    // Blank lines inside a value of several lines belong to it.
    for (const line of raw.trim() ? raw.replace(/^(?:[ \t]*\n)+/, "").trimEnd().split("\n") : []) { if (/^[^\s#-]/.test(line)) skipping = drop.has(line.split(":")[0].trim().replace(/^(["'])(.*)\1$/, "$2")); (skipping ? dropped : lines).push(line); }
    broken = dropped.join("\n");
  } catch {
    broken = raw;
    const value = (key: string) => new RegExp(`^${key}:[ \\t]*["']?([^"'\\n]+?)["']?[ \\t]*$`, "m").exec(raw)?.[1];
    const start = value(START_KEY); const color = value(COLOR_KEY);
    lines = [`${PROJECT_KEY}: project`, ...(validDate(start) ? [`${START_KEY}: ${start}`] : []), ...(validColor(color) ? [`${COLOR_KEY}: "${color}"`] : []),
      ...Object.values(BUDGET_KEYS).flatMap(key => budgetSeconds(Number(value(key))) === null ? [] : [`${key}: ${value(key)}`])];
  }
  const has = (key: string) => lines.some(line => new RegExp(`^(["']?)${key}\\1[ \\t]*:`).test(line));
  if (!has(PROJECT_KEY)) lines.unshift(`${PROJECT_KEY}: project`);
  if (!has(START_KEY)) lines.push(`${START_KEY}: ${today}`);
  return { lines, broken };
}

/**
 * The text with the blocks a sync writes for an edit made on two devices (`<<<<<<< LOCAL`, `=======`, `>>>>>>> REMOTE`) resolved to both sides, one after the other. A line both sides have is
 * kept once, except where code is involved: its fences would no longer match, and except a detail nested under a line only the other side has.
 */
function withoutConflicts(text: string): string {
  return text.replace(/^<{7}(?: .*)?\n([\s\S]*?)^={7}\n([\s\S]*?)^>{7}(?: .*)?(?:\n|$)/gm, (_block, ours: string, theirs: string) => {
    if (ours.trim() === theirs.trim()) return ours;
    const has = new Set(ours.split("\n")); if (/^\s*(?:`{3}|~{3})/m.test(ours + theirs)) return ours + theirs;
    const above: { depth: number; kept: boolean }[] = [];
    return ours + theirs.split("\n").filter(line => {
      if (!line.trim()) return true;
      const depth = indent(line); while (above.length && above[above.length - 1].depth >= depth) above.pop();
      const kept = !has.has(line) || (above.at(-1)?.kept === true && !line.includes("<!--organized:")); above.push({ depth, kept }); return kept;
    }).join("\n");
  });
}
/**
 * A project note written afresh from the tasks linked to it: every task once, under the heading for its status, subtasks under their parent when both share a heading.
 * Nothing the person wrote is dropped. Text above the first status heading stays on top, headings of their own stay below the board, what was nested under a task stays
 * under it, plain todos stay under their status heading, and anything else that stood under a status heading goes under `KEPT_HEADING`.
 */
export function rebuildProject(text: string, rows: ProjectRow[], unit: string, today = localDate()): string {
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const source = withoutConflicts(text.replace(/\r\n/g, "\n"));
  // A closed block of properties, or (when a sync lost the closing line) the lines that read like properties.
  const front = /^---\n([\s\S]*?)\n(?:---|\.\.\.)(?:\n|$)/.exec(source) ?? /^---\n((?:[^\s#:-][^:\n]*:.*(?:\n|$)(?:(?:[^\s#:-][^:\n]*:.*|[ \t]+\S.*|- .*)(?:\n|$))*)?)(?:---(?:\n|$))?/.exec(source);
  const { lines: head, broken } = properties(front?.[1] ?? "", today);
  // The blank first line keeps a second `---` block from being taken for the note's properties.
  const body = `\n${source.slice(front?.[0].length ?? 0)}`; const lines = body.split("\n");
  const headings = new Map<number, Section[]>(); const tasks = parseTasks(body, (line, section) => headings.set(line, section));
  const known = new Map(rows.map(row => [row.id, row]));

  // Which block each line belongs to, as `key\nline`: one copy of a task of the project (key: its id), a plain todo under a status heading (key: the heading), or none.
  const owner: (string | null)[] = lines.map(() => null); const gone = new Set<number>(); const first = new Map<string, number>();
  for (const [line, id] of linkedLines(lines, tasks)) if (known.has(id)) { gone.add(line); if (!first.has(id)) first.set(id, line); owner.fill(`${id}\n${line}`, line, ownEnd(lines, line)); }
  for (const task of tasks) {
    const section = task.section.at(-1); const name = section && boardName(section.text);
    if (task.id || !name || name === KEPT_HEADING || owner[task.line] !== null) continue;
    for (let line = task.line; line < ownEnd(lines, task.line); line++) owner[line] ??= `${name}\n${task.line}`;
  }
  const nested = new Map<string, { old: string; rows: string[] }[]>(); const plain = new Map<string, string[][]>(); const intro: string[] = []; const loose: string[] = []; const own: string[] = [];
  const blocksOf = new Map<string, string[]>(); let place = intro;
  lines.forEach((line, i) => {
    const heading = headings.get(i);
    if (heading) {
      const board = heading.some(h => boardName(h.text)); if (board) place = loose; else if (place !== intro) place = own;
      if (boardName(heading[heading.length - 1].text)) return;
    }
    if (gone.has(i)) return;
    const who = owner[i];
    if (who === null) { if (line.trim() || place.at(-1)?.trim()) place.push(line); return; }
    const block = blocksOf.get(who); if (block) { block.push(line); return; }
    const [key, from] = who.split("\n"); const started = [line]; blocksOf.set(who, started);
    if (known.has(key)) nested.set(key, [...(nested.get(key) ?? []), { old: lines[Number(from)], rows: started }]); else plain.set(key, [...(plain.get(key) ?? []), started]);
  });

  const at = (row: ProjectRow) => first.get(row.id) ?? lines.length; const ordered = [...rows].sort((a, b) => at(a) - at(b));
  const written = new Set<string>();
  const write = (row: ProjectRow, base: string): string[] => {
    if (written.has(row.id)) return []; written.add(row.id);
    const line = `${base}- [${row.marker}] ${titleOf(row)} <!--organized:${row.id}-->`; const inner = childBase(line, unit);
    return [line, ...nestedUnder(nested.get(row.id), line, inner),
      ...ordered.filter(child => child.parent === row.id && child.section === row.section).flatMap(child => write(child, inner))];
  };
  const top = (row: ProjectRow) => row.parent === null || known.get(row.parent)?.section !== row.section;
  const blocks: string[][] = [["---", ...head, "---"], trimmed(intro)];
  for (const name of BOARD) {
    const here = ordered.filter(row => row.section === name);
    // Tasks that name each other as parent have no top one; they are written where they come.
    const items = [...here.filter(top), ...here].flatMap(row => write(row, "")); items.push(...placed(plain.get(name), ""));
    if (items.length || name !== PROJECT_SECTIONS.canceled) blocks.push([`## ${name}`], items);
  }
  const kept = [...trimmed(loose), ...(broken ? ["", "````yaml", ...broken.split("\n"), "````"] : [])];
  if (kept.length) blocks.push([`## ${KEPT_HEADING}`], trimmed(kept));
  blocks.push(trimmed(own));
  const finish = (parts: string[][]) => `${parts.filter(block => block.length).map(block => block.join("\n")).join("\n\n")}\n`;
  const complete = (result: string) => parseTasks(result).filter(task => task.id && known.has(task.id)).length === rows.length;
  let result = finish(blocks);
  if (!complete(result)) {
    // Text such as an unclosed code block swallows the list after it. The board then stands alone and the whole old text goes below it as one code block, where it can swallow nothing.
    nested.clear(); written.clear(); const fence = "`".repeat(Math.max(3, ...[...source.matchAll(/`+/g)].map(run => run[0].length)) + 1);
    const board = BOARD.flatMap(name => { const here = ordered.filter(row => row.section === name); return here.length || name !== PROJECT_SECTIONS.canceled ? [[`## ${name}`], [...here.filter(top), ...here].flatMap(row => write(row, ""))] : []; });
    result = finish([["---", ...head, "---"], ...board, [`## ${KEPT_HEADING}`], [fence, ...source.trimEnd().split("\n"), fence]]);
    if (!complete(result)) throw new Error("a task title cannot be written as a todo");
  }
  return result.replace(/\n/g, newline);
}
