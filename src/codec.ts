import type { Section, Settings, Priority, Task } from "./model";
import { PRIORITIES } from "./model";
import { parser } from "@lezer/markdown";

/** `parent` is the line of the nearest todo this one is nested under (through plain bullets too), or null for a todo at the top of its list. */
/** `times` are the planned times a scheduled day's todo shows after its title (`Report · 10:00–11:00, 14:00–15:00`): written by the plugin from the task note, never read back into it. A todo unlinked from its task (Retire) keeps them as text. */
export interface TaskLine { line: number; raw: string; prefix: string; marker: string; title: string; id: string | null; repeat: boolean; section: Section[]; parent: number | null; times: string | null }
/** The planned times at the end of a todo's text, as `taskText` writes them (also all there is, once the title has been deleted). */
const TIMES = /(?:^| )· ((?:[0-2]\d:[0-5]\d–[0-2]\d:[0-5]\d)(?:, [0-2]\d:[0-5]\d–[0-2]\d:[0-5]\d)*)$/;
export const ID = /<!--organized:([a-zA-Z0-9_-]{8,80})-->/g;
const TASK = /^(\s*(?:[-+*]|\d+[.)]) \[)([^\]])(\] )(.*)$/;
/** The two parts of a task note's body: the description (the text itself, no heading) and an optional `## Sources` block. */
export const NOTE_SECTIONS = ["Description", "Sources"] as const;
export type NoteSection = typeof NOTE_SECTIONS[number];
/** Markers that act when typed. Any other letter is formatting only, so themes can style it freely. */
export const SECTION_MARKERS: Record<string, NoteSection> = { a: "Description", s: "Sources" };
export const PROJECT_MARKER = "j";
export const RECURRING_MARKER = "r";
/** Turns a todo into a standalone note and leaves a link to it. */
export const NOTE_MARKER = "n";
/** Opens the dialog that adds a block of time worked to the todo. */
export const TIME_MARKER = "t";
/** Adds an empty subtask under the todo. */
export const SUBTASK_MARKER = "+";
/** Blocks the task: it waits, and resurfaces in a daily note after a few days. */
export const BLOCKED_MARKER = "B";
/** Markers that only tick, reopen or cancel: on a plain todo they stay a plain edit (typed, clicked or picked from the long-press menu) instead of creating a task. */
export const PLAIN_MARKERS: readonly string[] = [" ", "x", "-"];
export const ACTION_MARKERS = `<>/!xX-*${Object.keys(SECTION_MARKERS).join("")}${PROJECT_MARKER}${RECURRING_MARKER}${NOTE_MARKER}${TIME_MARKER}${SUBTASK_MARKER}${BLOCKED_MARKER}`;
/**
 * Task note body: the description is the text itself and `## Sources` is the only heading Organized writes, so the note reads
 * naturally without the plugin. Older notes used `## Description`, `## Notes` (and `## Idea`/`## Question`) headings; they are
 * still read, merged into the description with nothing dropped, and rewritten in the new shape when saved or migrated.
 */
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)/;
/** Legacy headings that open a section. Any other heading inside text (a `## Plan` in a description) is content. */
const LEGACY_TITLES = ["Description", "Information", "Idea", "Question", "Sources", "Notes"].join("|");
function sectionRegex(headings: string[]): RegExp { return new RegExp(`(^|\\n)## (?:${headings.join("|")})[ \\t]*(?:\\n([\\s\\S]*?))?(?=\\n## (?:${LEGACY_TITLES})[ \\t]*(?:\\n|$)|$)`, "g"); }
/** Text of every section under one of these headings, joined; a duplicated heading keeps both texts. */
function legacySections(body: string, headings: string[]): string { return [...body.matchAll(sectionRegex(headings))].map(m => (m[2] ?? "").trim()).filter(Boolean).join("\n\n"); }
/** Has a heading from the old layout that this version no longer writes (`## Notes` counts, so notes with only that heading migrate too). */
export function hasLegacyHeading(body: string): boolean { return /(^|\n)## (?:Description|Information|Notes)[ \t]*(?:\n|$)/.test(body); }
function readLegacy(body: string): { description: string; sources: string } {
  let loose = body;
  for (const headings of [["Description", "Information"], ["Sources"], ["Notes"]]) loose = loose.replace(sectionRegex(headings), "$1");
  const description = [legacySections(body, ["Description", "Information"]), legacySections(body, ["Notes"]), loose.trim()].filter(Boolean).join("\n\n");
  return { description, sources: legacySections(body, ["Sources"]) };
}
/** Description and sources of a note body, in either layout. */
export function readNote(body: string, broad = false): { description: string; sources: string } {
  const text = body.replace(/\r\n/g, "\n");
  if (broad ? hasLegacyHeading(text) : /(^|\n)## (?:Description|Information)[ \t]*(?:\n|$)/.test(text)) return readLegacy(text);
  const heading = /(^|\n)## Sources[ \t]*\n/.exec(text);
  if (!heading) return { description: text.trim(), sources: "" };
  const before = text.slice(0, heading.index), after = text.slice(heading.index + heading[0].length);
  const next = /\n## /.exec(after);
  const sources = (next ? after.slice(0, next.index) : after).trim();
  return { description: [before.trim(), next ? after.slice(next.index + 1).trim() : ""].filter(Boolean).join("\n\n"), sources };
}
export function noteSection(body: string, section: NoteSection): string { return readNote(body)[section === "Description" ? "description" : "sources"]; }
function compose(description: string, sources: string, newline: string): string {
  const parts = [description.trim(), sources.trim() ? `## Sources\n${sources.trim()}` : ""].filter(Boolean);
  return parts.length ? `${parts.join("\n\n")}\n`.replace(/\n/g, newline) : "";
}
function rebuild(text: string, broad: boolean, change: (note: { description: string; sources: string }) => { description: string; sources: string }): string {
  const front = FRONTMATTER.exec(text)?.[0] ?? ""; const body = text.slice(front.length);
  const newline = body.includes("\r\n") || (!body && front.includes("\r\n")) ? "\r\n" : "\n";
  const lead = /^(?:\r?\n)*/.exec(body)![0] || (front ? newline : "");
  const next = change(readNote(body, broad));
  return `${front}${lead}${compose(next.description, next.sources, newline)}`;
}
/** Writes one part of the note, leaving the other as it is. Any older layout is rewritten in the new one. */
export function writeNoteSection(text: string, section: NoteSection, value: string): string {
  return rebuild(text, false, note => section === "Description" ? { ...note, description: value } : { ...note, sources: value });
}
/** The body of a note written in the old layout, rewritten in the new one; null when there is nothing to change. */
export function migrateNote(text: string): string | null {
  const front = FRONTMATTER.exec(text)?.[0] ?? "";
  if (!hasLegacyHeading(text.slice(front.length).replace(/\r\n/g, "\n"))) return null;
  return rebuild(text, true, note => note);
}
const cache = new Map<string, { tasks: TaskLine[]; headings: { line: number; section: Section[] }[] }>();
export function parseTasks(text: string, onHeading?: (line: number, section: Section[]) => void): TaskLine[] {
  const cached = cache.get(text);
  if (cached) { for (const h of cached.headings) onHeading?.(h.line, h.section); return cached.tasks; }
  const tasks: TaskLine[] = []; const headings: { line: number; section: Section[] }[] = [];
  let offset = 0;
  const lines = text.split("\n").map((raw, line) => { const row = { raw, line, from: offset }; offset += raw.length + 1; return row; });
  let bodyStart = 0;
  if (lines[0].raw.replace(/\r$/, "") === "---") {
    const end = lines.findIndex((row, index) => index > 0 && /^(---|\.\.\.)\r?$/.test(row.raw));
    bodyStart = end < 0 ? text.length : lines[end].from + lines[end].raw.length + 1;
  }
  const rowAt = (position: number) => {
    let low = 0; let high = lines.length;
    while (low + 1 < high) { const mid = (low + high) >>> 1; if (lines[mid].from <= position) low = mid; else high = mid; }
    return lines[low];
  };
  const section: Section[] = []; const counts = new Map<string, number>(); const enclosing: { to: number; task: number | null }[] = [];
  parser.parse(text.slice(bodyStart)).iterate({ enter(node) {
    // A real Markdown tree, not regex heuristics, defines which text is code,
    // HTML, quoted content or an actual list item (including nested fences).
    if (["FencedCode", "CodeBlock", "Blockquote", "HTMLBlock", "CommentBlock"].includes(node.name)) return false;
    const { raw, line } = rowAt(node.from + bodyStart);
    if (/^(ATXHeading|SetextHeading)[1-6]$/.test(node.name)) {
      const level = Number(node.name.slice(-1));
      const title = raw.replace(/^ {0,3}#{1,6}(?:\s+|$)/, "").replace(/\s+#+\s*$/, "").trim();
      while (section.length && section[section.length - 1].level >= level) section.pop();
      const key = JSON.stringify(section) + level + title; const ordinal = counts.get(key) ?? 0; counts.set(key, ordinal + 1);
      section.push({ level, text: title, ordinal }); headings.push({ line, section: section.map(s => ({ ...s })) });
    }
    if (node.name !== "ListItem") return;
    // The list items this one is nested in: a todo is a subtask of the nearest enclosing todo.
    while (enclosing.length && enclosing[enclosing.length - 1].to <= node.from) enclosing.pop();
    const match = TASK.exec(raw.replace(/\r$/, "")); const ids = match ? [...match[4].matchAll(ID)] : [];
    const parent = [...enclosing].reverse().find(item => item.task !== null)?.task ?? null;
    enclosing.push({ to: node.to, task: match && ids.length <= 1 ? line : null });
    if (!match || ids.length > 1) return;
    const text = match[4].replace(ID, "").replace(/<!--organized:repeat-->/g, "").trim(); const times = ids.length ? TIMES.exec(text) : null;
    tasks.push({ line, raw, prefix: match[1], marker: match[2], title: times ? text.slice(0, times.index).trim() : text, id: ids[0]?.[1] ?? null, repeat: match[4].includes("<!--organized:repeat-->"), section: section.map(s => ({ ...s })), parent, times: times?.[1] ?? null });
  } });
  cache.set(text, { tasks, headings }); if (cache.size > 4) cache.delete(cache.keys().next().value!);
  for (const h of headings) onHeading?.(h.line, h.section);
  return tasks;
}
/** The todos nested under the todo on `line`, at any depth, in document order. */
export function descendants(tasks: TaskLine[], line: number): TaskLine[] {
  const family = new Set([line]);
  return tasks.filter(t => t.parent !== null && family.has(t.parent) && (family.add(t.line), true));
}
/** For every linked todo in the note that occurs once: the id of the todo it is nested under (null at the top of its list, or under a todo that is not linked or occurs twice). */
export function parentIds(text: string): Map<string, string | null> {
  const tasks = parseTasks(text); const seen = new Map<string, number>(); for (const t of tasks) if (t.id) seen.set(t.id, (seen.get(t.id) ?? 0) + 1);
  const unique = (t: TaskLine | undefined): string | null => t?.id && seen.get(t.id) === 1 ? t.id : null;
  return new Map(tasks.flatMap(t => unique(t) ? [[t.id!, unique(tasks.find(p => p.line === t.parent)) ] as const] : []));
}
/** Linked todos whose parent this note cannot tell: a task on more than one line (a todo copied and pasted), and the todos right under such a line. */
export function unclearIds(text: string): Set<string> {
  const tasks = parseTasks(text); const seen = new Map<string, number>(); for (const t of tasks) if (t.id) seen.set(t.id, (seen.get(t.id) ?? 0) + 1);
  const twice = (t: TaskLine | undefined) => !!t?.id && seen.get(t.id)! > 1;
  return new Set(tasks.flatMap(t => t.id && (twice(t) || twice(tasks.find(p => p.line === t.parent))) ? [t.id] : []));
}
/** Whether two maps from `parentIds` describe the same nesting. */
export const sameNesting = (a: Map<string, string | null>, b: Map<string, string | null>): boolean => [...new Set([...a.keys(), ...b.keys()])].every(id => (a.get(id) ?? null) === (b.get(id) ?? null));
export function taskText(task: TaskLine, updates: { title?: string; marker?: string; id?: string | null; repeat?: boolean; times?: string | null }): string {
  const id = Object.prototype.hasOwnProperty.call(updates, "id") ? updates.id : task.id; const repeat = updates.repeat ?? task.repeat;
  const times = Object.prototype.hasOwnProperty.call(updates, "times") ? updates.times : task.times;
  return `${task.prefix}${updates.marker ?? task.marker}] ${updates.title ?? task.title}${times ? ` · ${times}` : ""}${id ? ` <!--organized:${id}-->` : ""}${repeat ? " <!--organized:repeat-->" : ""}${task.raw.endsWith("\r") ? "\r" : ""}`;
}
export function replaceTask(text: string, task: TaskLine, updates: Parameters<typeof taskText>[1]): string {
  const lines = text.split("\n"); if (lines[task.line] !== task.raw) throw new Error("Task line changed. Retry from its current position.");
  lines[task.line] = taskText(task, updates); return lines.join("\n");
}
/** Index just after the last non-blank line before `end`, so appended items sit directly under existing ones. */
function afterContent(lines: string[], end: number, floor: number): number {
  let at = end; while (at > floor && lines[at - 1].trim() === "") at--;
  return at;
}
export function insertTask(text: string, line: string, section: Section[]): { text: string; missing: boolean } {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/); let insert = -1;
  const headings: { line: number; section: Section[] }[] = [];
  parseTasks(text, (line, section) => headings.push({ line, section }));
  if (!section.length) {
    insert = headings[0]?.line ?? lines.length;
  } else {
    // The exact path first. A path of one heading also matches that heading nested deeper (a template that puts it under another one), so each further task does not add one more copy of it; longer paths stay exact.
    const wanted = section[section.length - 1];
    const found = headings.find(h => JSON.stringify(h.section) === JSON.stringify(section))
      ?? (section.length > 1 ? [] : headings).filter(h => h.section[h.section.length - 1].text === wanted.text && h.section[h.section.length - 1].level === wanted.level)[wanted.ordinal];
    if (found) {
      const end = headings.find(h => h.line > found.line && h.section[h.section.length - 1].level <= section[section.length - 1].level)?.line ?? lines.length;
      insert = afterContent(lines, end, found.line + 1);
      // A heading with nothing under it keeps its blank separator above the new item.
      if (insert === found.line + 1 && insert < end) insert++;
    }
  }
  if (insert < 0) {
    let parent: { line: number; section: Section[] } | undefined;
    for (let length = section.length - 1; length > 0 && !parent; length--) parent = headings.find(h => JSON.stringify(h.section) === JSON.stringify(section.slice(0, length)));
    const generated: string[] = [];
    for (let depth = parent?.section.length ?? 0; depth < section.length; depth++) {
      const desired = section[depth];
      const existing = headings.filter(h => h.section.length === depth + 1 && h.section[depth].text === desired.text && h.section[depth].level === desired.level && JSON.stringify(h.section.slice(0, depth)) === JSON.stringify(section.slice(0, depth))).length;
      for (let ordinal = existing; ordinal <= desired.ordinal; ordinal++) generated.push(`${"#".repeat(desired.level)} ${desired.text}`, "");
    }
    const end = parent ? headings.find(h => h.line > parent.line && h.section[h.section.length - 1].level <= parent.section[parent.section.length - 1].level)?.line ?? lines.length : lines.length;
    // A trailing newline stays the last thing in the file; blank lines are added only where they separate blocks.
    const at = afterContent(lines, end === lines.length && lines[end - 1] === "" ? end - 1 : end, 0);
    const block = [...(at > 0 ? [""] : []), ...generated, line, ...(at < lines.length && lines[at].trim() !== "" ? [""] : at === lines.length ? [""] : [])];
    lines.splice(at, 0, ...block);
    return { text: lines.join(newline), missing: true };
  }
  lines.splice(insert, 0, line); return { text: lines.join(newline), missing: false };
}
/** Status sections of a project note, in the order a project reads: what is being done, what waits, what is finished. */
export const PROJECT_SECTIONS = { in_progress: "In progress", open: "Open", completed: "Done", canceled: "Canceled" } as const;
/** A blocked task waits under the Open heading of a project note: it is not done, and its todo shows the blocked icon. */
const projectStatus = (status: Task["status"]): keyof typeof PROJECT_SECTIONS => status === "blocked" ? "open" : status;
/** Recurring tasks never finish, so in a project note they live under their own heading instead of a status one. */
export const PROJECT_ONGOING = "Ongoing";
export const projectSection = (task: { recurring: boolean; status: Task["status"] }): string => task.recurring ? PROJECT_ONGOING : PROJECT_SECTIONS[projectStatus(task.status)];
/** The heading path to use for `name` in a note: an existing heading of that name at any level, else a new level-2 heading. */
export function sectionNamed(text: string, name: string): Section[] {
  let found: Section[] | null = null;
  parseTasks(text, (_line, section) => { if (!found && section.at(-1)?.text.toLocaleLowerCase() === name.toLocaleLowerCase()) found = section; });
  return found ?? [{ level: 2, text: name, ordinal: 0 }];
}
/** Moves the single line carrying `id` under the heading `name`, creating the heading when it is missing. A line already there stays where it is. */
export function moveTask(text: string, id: string, name: string): string {
  const matches = parseTasks(text).filter(t => t.id === id); if (matches.length !== 1) throw new Error("Occurrence is missing or ambiguous; preserved for repair.");
  const target = sectionNamed(text, name); if (JSON.stringify(matches[0].section) === JSON.stringify(target)) return text;
  // What is nested under the line travels with it; left behind it would be indented under nothing, which Markdown reads as code.
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const lines = text.split(/\r?\n/); const [moved, ...nested] = rebase(lines.splice(matches[0].line, blockEnd(lines, matches[0].line) - matches[0].line), "");
  const placed = insertTask(lines.join("\n"), moved, target).text;
  if (!nested.length) return placed.replace(/\n/g, newline);
  const result = placed.split("\n"); result.splice(parseTasks(placed).find(t => t.id === id)!.line + 1, 0, ...nested); return result.join(newline);
}
export function removeUnique(text: string, id: string, repeatOnly = false): string {
  const matches = parseTasks(text).filter(t => t.id === id && (!repeatOnly || t.repeat));
  if (matches.length !== 1) throw new Error("Occurrence is missing or ambiguous; preserved for repair.");
  const lines = text.split("\n"); dropLine(lines, matches[0].line); return lines.join("\n");
}
/** Removes the line at index `at`. What was nested under it moves out to its level: left where it was, an indented line with no list above it is a code block (or joins the list above it), and the task on it is lost. */
function dropLine(lines: string[], at: number): void {
  const nested = lines.slice(at + 1, blockEnd(lines, at));
  lines.splice(at, nested.length + 1, ...(nested.length ? rebase(nested, /^\s*/.exec(lines[at])![0]) : []));
}
/** Removes the given zero-based lines, each with the nesting kept as `removeUnique` keeps it. */
export function removeLines(text: string, at: number[]): string {
  const lines = text.split("\n"); for (const line of [...at].sort((a, b) => b - a)) dropLine(lines, line); return lines.join("\n");
}
/** Zero-based lines of repeat copies that say exactly what an earlier open copy of the same task says: what two devices that both filled a note leave behind once a sync merges them. A line with something nested under it stays. */
export function duplicateRepeats(tasks: TaskLine[]): number[] {
  const first = new Map<string, string>(); const parents = new Set(tasks.map(t => t.parent));
  return tasks.filter(t => {
    if (!t.id || !t.repeat || t.marker !== " ") return false;
    const raw = first.get(t.id); if (raw === undefined) { first.set(t.id, t.raw); return false; }
    return raw === t.raw && !parents.has(t.line);
  }).map(t => t.line);
}
const indentation = (raw: string): number => /^\s*/.exec(raw)![0].replace(/\t/g, "    ").length;
/** The column text reaches after `text`, tabs going to the next multiple of four as Markdown reads them. */
const column = (text: string): number => [...text].reduce((col, ch) => ch === "\t" ? col + 4 - col % 4 : col + 1, 0);
/** The indentation of a todo's direct subtask: one `unit` in from the todo, or as far as its text starts when that is further (an ordered item like `  1. ` is wider than one tab), or Markdown does not nest the subtask. */
export function childBase(raw: string, unit: string): string {
  const lead = /^\s*/.exec(raw)![0]; const base = `${lead}${unit}`; const text = column(/^\s*(?:[-+*]|\d+[.)]) /.exec(raw)![0]);
  return column(base) >= text ? base : " ".repeat(text);
}
/** Inserts `line` as the last subtask of the todo `parentId`, after everything already nested under it; null when that todo is not in the text exactly once. */
export function insertUnder(text: string, parentId: string, line: string, unit = "\t"): string | null {
  const parents = parseTasks(text).filter(t => t.id === parentId); if (parents.length !== 1) return null;
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const lines = text.split(/\r?\n/); const own = lines[parents[0].line];
  let end = parents[0].line + 1; while (end < lines.length && lines[end].trim() && indentation(lines[end]) > indentation(own)) end++;
  lines.splice(end, 0, `${childBase(own, unit)}${line}`); return lines.join(newline);
}
/**
 * Zero-based lines of extra copies of the task `id` in one note: the ones that read exactly like the kept copy (the marker aside) and hold nothing nested. This is what a sync merge of two devices' edits leaves behind.
 * The copy at line `keep` stays (else the first one). A copy that differs in any way, or has something nested under it, is not listed: which line is meant is then unclear.
 */
export function identicalCopies(text: string, id: string, keep?: number): number[] {
  const lines = text.split(/\r?\n/); const copies = parseTasks(text).filter(t => t.id === id);
  const key = (task: TaskLine) => task.raw.replace(/\[.\]/, "[ ]"); const kept = copies.find(t => t.line === keep) ?? copies[0];
  return copies.filter(t => t !== kept && key(t) === key(kept) && blockEnd(lines, t.line) === t.line + 1).map(t => t.line);
}
/** Where a todo's block (the todo and everything nested under it) ends, as a line index. */
function blockEnd(lines: string[], line: number): number {
  let end = line + 1; while (end < lines.length && lines[end].trim() && indentation(lines[end]) > indentation(lines[line])) end++;
  return end;
}
/** Gives a block of lines a new base indentation: the whitespace of its first line is swapped for `base`, so everything nested keeps its relative depth. */
function rebase(block: string[], base: string): string[] {
  const old = /^\s*/.exec(block[0])![0];
  return block.map(row => row.startsWith(old) ? base + row.slice(old.length) : base + row.trimStart());
}
/**
 * Moves the todo `childId` (with everything nested under it) to be the last subtask of the todo `parentId`, indented one `unit` in (what Obsidian's own Tab key
 * inserts). Null when nothing should move: either todo is missing or occurs twice, the child is already under the parent, the parent is under the child, or (unless
 * `force`) the child is already nested under another todo.
 */
export function nestUnder(text: string, childId: string, parentId: string, force = false, unit = "\t"): string | null {
  const tasks = parseTasks(text); const children = tasks.filter(t => t.id === childId); const parents = tasks.filter(t => t.id === parentId);
  if (children.length !== 1 || parents.length !== 1) return null;
  const [child] = children; const [parent] = parents;
  if (descendants(tasks, child.line).includes(parent) || descendants(tasks, parent.line).includes(child) || (!force && child.parent !== null)) return null;
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const lines = text.split(/\r?\n/);
  // Indentation alone can put the parent inside the child's block (a numbered item with a two-space child) without the Markdown tree agreeing; moving the block would take the parent with it.
  const end = blockEnd(lines, child.line); if (parent.line > child.line && parent.line < end) return null;
  const block = lines.splice(child.line, end - child.line);
  // Taking the block out can change how the rest parses (a paragraph that was inside it), and the parent may stop being a todo.
  const moved = parseTasks(lines.join("\n")).find(t => t.id === parentId); if (!moved) return null;
  lines.splice(blockEnd(lines, moved.line), 0, ...rebase(block, childBase(lines[moved.line], unit))); return lines.join(newline);
}
/** Re-indents a subtask that is already directly under its parent but not by one `unit` (for example two spaces where Obsidian's Tab inserts a tab); null when it is right or is not a direct subtask. */
export function fixIndent(text: string, childId: string, parentId: string, unit = "\t"): string | null {
  const tasks = parseTasks(text); const children = tasks.filter(t => t.id === childId); const parents = tasks.filter(t => t.id === parentId);
  if (children.length !== 1 || parents.length !== 1 || children[0].parent !== parents[0].line) return null;
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const lines = text.split(/\r?\n/); const base = childBase(lines[parents[0].line], unit);
  if (/^\s*/.exec(lines[children[0].line])![0] === base) return null;
  const end = blockEnd(lines, children[0].line); lines.splice(children[0].line, end - children[0].line, ...rebase(lines.slice(children[0].line, end), base)); return lines.join(newline);
}
export function sortTasks(text: string, line: number, scope: Settings["sortScope"], priorities: Map<string, Priority>): string {
  if (scope === "none") return text;
  const tasks = parseTasks(text); const target = tasks.find(t => t.line === line); if (!target) return text;
  const newline = text.includes("\r\n") ? "\r\n" : "\n"; const lines = text.split(/\r?\n/);
  const indent = indentation(target.raw);
  let group = tasks.filter(t => JSON.stringify(t.section) === JSON.stringify(target.section) && indentation(t.raw) === indent && t.parent === target.parent);
  const endOfBlock = (task: TaskLine) => {
    let end = task.line + 1;
    while (end < lines.length && lines[end].trim() && indentation(lines[end]) > indent) end++;
    return end;
  };
  if (scope === "list") {
    let start = group.indexOf(target); let end = start;
    // Plain bullets between two todos (such as the link a converted todo leaves behind) do not end the list; they keep their place.
    const bulletsOnly = (from: number, to: number) => lines.slice(from, to).every(l => l.trim() && indentation(l) === indent && /^\s*(?:[-+*]|\d+[.)])\s/.test(l));
    while (start > 0 && bulletsOnly(endOfBlock(group[start - 1]), group[start].line)) start--;
    while (end < group.length - 1 && bulletsOnly(endOfBlock(group[end]), group[end + 1].line)) end++;
    group = group.slice(start, end + 1);
  }
  // What is being worked on comes first; blocked todos wait below every open one, and forwarded, scheduled and finished lines are no longer open work, so they rank below those.
  const rank = (task: TaskLine) => task.marker === "/" ? -1 : task.marker === BLOCKED_MARKER ? PRIORITIES.length : ["<", ">", "x", "X", "-"].includes(task.marker) ? PRIORITIES.length + 1 : PRIORITIES.indexOf(priorities.get(task.id ?? "") ?? "none");
  const sorted = [...group].sort((a, b) => rank(a) - rank(b));
  if (scope === "first") {
    const selected = group.find(t => t.line === line)!;
    sorted.splice(sorted.indexOf(selected), 1); sorted.unshift(selected);
  }
  const blocks = sorted.map(t => lines.slice(t.line, endOfBlock(t)));
  for (let i = group.length - 1; i >= 0; i--) lines.splice(group[i].line, endOfBlock(group[i]) - group[i].line, ...blocks[i]);
  return lines.join(newline);
}
/** Orders every list of a note the way `sortTasks` orders the one holding a changed todo, for a note that was filled with several todos at once. `first` has no meaning for a whole note, so it orders by list. */
export function sortAll(text: string, scope: Settings["sortScope"], priorities: Map<string, Priority>): string {
  if (scope === "none") return text;
  let result = text;
  // Re-read after each list: ordering one list moves its lines, never the lines of another; ordering a list twice changes nothing.
  for (let i = 0; i < parseTasks(result).length; i++) { const task = parseTasks(result)[i]; result = sortTasks(result, task.line, scope === "first" ? "list" : scope, priorities); }
  return result;
}
