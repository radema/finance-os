import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { GoalListView } from "../../engine/goalViews.ts";
import { GoalsList } from "./GoalsListScreen.tsx";

const goal = (id: string, name: string, slot: number): GoalListView["goals"][number] => ({
  id,
  name,
  slot,
  priority: "Need",
  value: 1_000_00,
  target: 2_000_00,
  missingPrices: false,
  outlook: { status: "on_track", pSuccess: 0.9, requiredP: 0.8 },
});

describe("Goals list (AC-25)", () => {
  const html = renderToStaticMarkup(
    createElement(GoalsList, {
      goals: [goal("a", "Home deposit", 1), goal("b", "Retirement", 2)],
      gapOf: () => 5_00,
    }),
  );

  it("renders one entry with a detail link for each goal", () => {
    expect(html.match(/<li\b/g)).toHaveLength(2);
    expect(html).toContain('href="#/goals/detail/a"');
    expect(html).toContain('href="#/goals/detail/b"');
    expect(html).toContain("Home deposit");
    expect(html).toContain("Retirement");
  });

  it("keeps all labelled fields in reading order for each goal", () => {
    const entry = html.split('<li class="goals-list-entry">')[1] ?? "";
    const text = entry.replace(/<span[^>]*class="term-popover".*?<\/span><\/span>/g, "");
    const positions = [
      "Home deposit",
      "Priority",
      "Status",
      "P</button> vs",
      "Value</dt>",
      "Target</dt>",
      "Value vs target",
      "Plan gap",
    ].map((label) => text.indexOf(label));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});
