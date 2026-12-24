// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { Notice } from "./__mocks__/obsidian";
import { installObsidianDom } from "./__mocks__/obsidianDom";
import { harness } from "./harness";

installObsidianDom();
const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };

describe("which notes hold a task", () => {
  it("keeps the newest read when an older read of the same note finishes last", async () => {
    const h = harness(); const task = await h.repo.create("Refs"); const note: any = await h.add("Note.md", "");
    await h.service.refs(task.id);
    const older = deferred<string>(); const newer = deferred<string>();
    h.raw.vault.read.mockImplementationOnce(() => older.promise).mockImplementationOnce(() => newer.promise);
    const first = h.repo.noteChanged(note); const second = h.repo.noteChanged(note);
    newer.resolve(""); await second; older.resolve(`- [ ] Refs <!--organized:${task.id}-->`); await first;
    expect(await h.service.refs(task.id)).toEqual([]);
  });
  it("does not remember a read of a note that was deleted meanwhile", async () => {
    const h = harness(); const task = await h.repo.create("Refs"); const note: any = await h.add("Note.md", "");
    await h.service.refs(task.id); const slow = deferred<string>(); h.raw.vault.read.mockImplementationOnce(() => slow.promise);
    const pending = h.repo.noteChanged(note); h.repo.forgetPath("Note.md"); slow.resolve(`- [ ] Refs <!--organized:${task.id}-->`); await pending;
    expect(await h.service.refs(task.id)).toEqual([]);
  });
  it("reads only the notes that hold the task once the vault was looked through, and still finds new and changed ones", async () => {
    const h = harness(); const task = await h.repo.create("Find me"); const line = `- [ ] Find me <!--organized:${task.id}-->`; const reads = () => h.raw.vault.read.mock.calls.length;
    for (let i = 0; i < 50; i++) await h.add(`Notes/${i}.md`, "words"); await h.add("Holds.md", line); await h.repo.occurrences(task.id);
    const before = reads(); expect((await h.repo.occurrences(task.id)).map(o => o.file.path)).toEqual(["Holds.md"]); expect(reads() - before).toBe(1);
    await h.add("New.md", line); h.texts.set("Notes/7.md", line); expect((await h.repo.occurrences(task.id)).map(o => o.file.path)).toEqual(["Notes/7.md", "Holds.md", "New.md"]);
    // A note that lost the todo between the two looks is not reported.
    h.texts.set("New.md", ""); vi.spyOn(h.repo, "idsIn").mockResolvedValue(new Set([task.id])); expect((await h.repo.occurrences(task.id)).map(o => o.file.path)).toEqual(["Notes/7.md", "Holds.md"]);
  });
  it("knows every subtask's parent in one pass: the first that lists it, stale links left out", async () => {
    const h = harness(); const [one, two, kid] = [await h.repo.create("One"), await h.repo.create("Two"), await h.repo.create("Kid")]; for (const id of [one.id, two.id]) await h.repo.update(id, t => ({ ...t, subtasks: ["[[Gone]]", "[[Kid]]"] }));
    expect([...await h.repo.parents()]).toEqual([[kid.id, one.id]]); expect((await h.repo.parentOf(kid.id))!.id).toBe(one.id);
  });
  it("reads the unsaved text of the note being edited", async () => {
    const h = harness(); const task = await h.repo.create("Typed"); const note: any = await h.add("Note.md", ""); await h.repo.occurrences(task.id);
    h.setActive(note, `- [ ] Typed <!--organized:${task.id}-->`); expect(await h.repo.occurrences(task.id)).toHaveLength(1); h.clearActive(); expect(await h.repo.occurrences(task.id)).toHaveLength(0);
  });
});
describe("Undo", () => {
  it("of an older notice takes back that change, not the newest one, and only once", async () => {
    const h = harness(); const a: any = await h.add("A.md", "a1"); const b: any = await h.add("B.md", "b1"); const press = (n: number) => { ((Notice.instances[n].message as unknown as DocumentFragment).querySelector("button") as HTMLElement).click(); };
    Notice.instances.length = 0;
    for (const file of [a, b]) { const changes: any[] = []; const before = h.texts.get(file.path)!; await h.service.edit(file, before, `${before}!`, changes); h.service.summarize(changes, "Changed"); }
    press(0); await new Promise(done => setTimeout(done)); expect([h.texts.get("A.md"), h.texts.get("B.md")]).toEqual(["a1", "b1!"]);
    press(0); await new Promise(done => setTimeout(done)); expect(Notice.instances.at(-1)!.text).toBe("Nothing changed: No change is left to take back."); expect(h.texts.get("B.md")).toBe("b1!");
    await h.service.undo(); expect(h.texts.get("B.md")).toBe("b1");
  });
});
describe("convert todos race", () => {
  it("creates no task notes when the note changes while the confirmation is open", async () => {
    const h = harness(); const file: any = await h.add("Note.md", "- [ ] One");
    h.confirm.mockImplementationOnce(async () => { h.texts.set("Note.md", "- [ ] One\nedited"); return true; });
    await expect(h.service.convertTodos(file)).rejects.toThrow("changed");
    expect(await h.repo.list()).toEqual([]); expect(h.texts.get("Note.md")).toBe("- [ ] One\nedited");
  });
});
