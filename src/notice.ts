import { Notice, Platform } from "obsidian";

/** A notice on screen whose detail line can change while work goes on. */
export interface ShownNotice { update(detail: string): void; hide(): void }

/** Obsidian's own notice buttons (named in the 1.16 API notes, but missing from the published typings). */
interface ButtonNotice { addButton(label: string, run: () => void): unknown }
const hasButtons = (notice: object): notice is ButtonNotice => "addButton" in notice;

/** Every notice of the plugin has this shape: a short title, an optional line that explains it, and Undo when there is something to take back.
 *  `duration` is in milliseconds (0 stays until closed); without one, a notice with a detail line stays long enough to be read.
 *  On a phone it is plain text with Obsidian's own button: Obsidian 1.16 draws that natively, above everything, while a notice with elements or classes of our own stays
 *  in the page, where the note covers it when a side panel is open, and takes the notices of every other plugin with it. */
export function notify(title: string, detail = "", { duration, undo }: { duration?: number; undo?: () => void } = {}): ShownNotice {
  const time = duration ?? (detail ? 8000 : undefined);
  if (Platform.isPhone && (!undo || hasButtons(Notice.prototype))) {
    const notice = new Notice(detail ? `${title}\n${detail}` : title, time);
    if (undo && hasButtons(notice)) notice.addButton("Undo", undo);
    return { update: text => { if (detail) notice.setMessage(`${title}\n${text}`); }, hide: () => { notice.hide(); } };
  }
  const fragment = createFragment(); const el = fragment.createDiv({ cls: "organized-notice" });
  el.createDiv({ cls: "organized-notice-title", text: title });
  const line = detail ? el.createDiv({ cls: "organized-notice-detail", text: detail }) : null;
  if (undo) el.createEl("button", { text: "Undo", cls: "organized-notice-undo" }).addEventListener("click", undo);
  const notice = new Notice(fragment, time);
  return { update: text => { line?.setText(text); }, hide: () => { notice.hide(); } };
}
