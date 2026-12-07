/// <reference types="node" />

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const stylesheet = readFileSync(
  resolve(process.cwd(), "packages/ui/src/styles.css"),
  "utf8",
);

function declarationBlock(selector: string): string {
  const escaped = selector
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  return stylesheet.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
}

describe("Jotday styling contracts", () => {
  it("keeps recent-note tabs outside the visible note body", () => {
    expect(declarationBlock(".note-window")).toMatch(/padding-left:\s*100px/);
    expect(declarationBlock(".note-window::before")).toMatch(
      /inset:\s*0 0 0 100px/,
    );
    expect(declarationBlock(".recent-note-tabs")).toMatch(/width:\s*100px/);
    expect(declarationBlock(".recent-note-tab")).toMatch(/width:\s*30px/);
    expect(declarationBlock(".recent-note-tab")).toMatch(/justify-self:\s*end/);
    expect(
      declarationBlock(
        ".recent-note-tab:hover,\r\n.recent-note-tab:focus-visible",
      ),
    ).toMatch(/width:\s*100px/);
  });

  it("uses a compact note-kind menu", () => {
    const menuItem = declarationBlock(".note-window-create-menu button");
    expect(menuItem).toMatch(/font-size:\s*10px/);
    expect(menuItem).toMatch(/padding:\s*5px 6px/);
    expect(menuItem).toMatch(/gap:\s*5px/);
  });

  it("hides only the notebook scrollbar without disabling scrolling", () => {
    const notebookScroll = declarationBlock(".notebook-scroll");
    expect(notebookScroll).toMatch(/overflow-y:\s*auto/);
    expect(notebookScroll).toMatch(/scrollbar-width:\s*none/);
    expect(notebookScroll).toMatch(
      /scrollbar-color:\s*transparent transparent/,
    );
  });

  it("dims and crosses out checked task text", () => {
    const completedTask = declarationBlock(
      '.rich-note-content li.task-list-item[data-checked="true"] > div',
    );
    expect(completedTask).toMatch(/color:\s*#727b82/);
    expect(completedTask).toMatch(/text-decoration:\s*line-through/);
  });

  it("keeps task checkboxes circular and on the same row as their text", () => {
    const taskItem = declarationBlock(".rich-note-content li.task-list-item");
    const checkbox = declarationBlock(
      '.rich-note-content li.task-list-item input[type="checkbox"]',
    );

    expect(taskItem).toMatch(/display:\s*flex/);
    expect(checkbox).toMatch(/border-radius:\s*50%/);
  });

  it("meets DESIGN.md compliance for glass themes, viewport units, and selection", () => {
    const redesignCss = readFileSync(
      resolve(process.cwd(), "packages/ui/src/workspace/redesign.css"),
      "utf8",
    );
    const glassCss = readFileSync(
      resolve(process.cwd(), "packages/ui/src/workspace/glass.css"),
      "utf8",
    );
    const appleGlassCss = readFileSync(
      resolve(process.cwd(), "packages/ui/src/workspace/apple-glass.css"),
      "utf8",
    );
    const desktopShellCss = readFileSync(
      resolve(process.cwd(), "apps/desktop/src/shell.css"),
      "utf8",
    );

    expect(redesignCss).not.toMatch(/#dad2f8|#ddd7fa/i);
    expect(appleGlassCss).not.toMatch(/#dad2f8|#ddd7fa|#c4bbfe/i);
    expect(desktopShellCss).not.toMatch(/body\s*\{\s*user-select:\s*none/);
    expect(stylesheet).not.toMatch(/\b100vh\b/);
    expect(desktopShellCss).not.toMatch(/\b100vh\b/);
    expect(glassCss).toMatch(/prefers-reduced-transparency:\s*reduce/);
    expect(glassCss).toMatch(/prefers-contrast:\s*more/);
    expect(appleGlassCss).toMatch(/prefers-reduced-transparency:\s*reduce/);
    expect(appleGlassCss).toMatch(/prefers-contrast:\s*more/);
    expect(appleGlassCss).toMatch(/color-scheme:\s*light/);
    expect(appleGlassCss).not.toMatch(/apple-glass-dark/);
    expect(appleGlassCss).not.toMatch(/color-scheme:\s*dark/);
    expect(appleGlassCss).toMatch(
      /\[data-ui-skin="apple-glass-clear"\][\s\S]*backdrop-filter:\s*none\s*!important/,
    );
  });
});
