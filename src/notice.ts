import { Notice } from "obsidian";

/** A notice on screen whose detail line can change while work goes on. */
export interface ShownNotice { update(detail: string): void; hide(): void }

/** Every notice of the plugin has this shape: a short bold title, an optional muted line that explains it, and Undo when there is something to take back.
 *  `duration` is in milliseconds (0 stays until closed); without one, a notice with a detail line stays long enough to be read. */
export function notify(title: string, detail = "", { duration, undo }: { duration?: number; undo?: () => void } = {}): ShownNotice {
  const fragment = createFragment(); const el = fragment.createDiv({ cls: "organized-notice" });
  el.createDiv({ cls: "organized-notice-title", text: title });
  const line = detail ? el.createDiv({ cls: "organized-notice-detail", text: detail }) : null;
  if (undo) el.createEl("button", { text: "Undo", cls: "organized-notice-undo" }).addEventListener("click", undo);
  const notice = new Notice(fragment, duration ?? (detail ? 8000 : undefined));
  return { update: text => { line?.setText(text); }, hide: () => { notice.hide(); } };
}
