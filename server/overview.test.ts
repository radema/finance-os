import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GoalListView } from "../engine/goalViews.ts";
import type { IndependenceView } from "../engine/independenceView.ts";
import type { OverviewView } from "../engine/overviewView.ts";
import type { PerformanceView, PlanVsActualView } from "../engine/trackingViews.ts";
import { startServer } from "./index.ts";

describe("GET /api/overview", () => {
  let dataDir: string;
  let stop: (() => Promise<void>) | undefined;
  let url: string;

  beforeEach(async () => {
    dataDir = mkdtempSync(join(tmpdir(), "gbi-overview-"));
    const server = await startServer({ dataDir, port: 0, today: "2026-12-10" });
    stop = server.close;
    url = server.url;
  });
  afterEach(async () => {
    await stop?.();
    stop = undefined;
    rmSync(dataDir, { recursive: true, force: true });
  });

  const get = async <T>(path: string): Promise<T> =>
    (await (await fetch(`${url}${path}`)).json()) as T;

  it("answers an empty data folder without an error", async () => {
    const view = await get<OverviewView>("/api/overview");
    expect(view.goals).toEqual([]);
    expect(view.keyNumbers).toEqual({
      netWorth: null,
      marketChange: null,
      ytdTwr: null,
      fiWealth: null,
    });
    expect(view.plan.latest).toBeNull();
    expect(view.stalePrices).toEqual([]);
  });

  it("tracks the November gaps and the reporting month through CSV recovery", async () => {
    expect((await fetch(`${url}/api/sample-data`, { method: "POST" })).ok).toBe(true);
    const overview = () => get<OverviewView>("/api/overview");
    const recovery = () =>
      get<{ recovery: OverviewView["priceRecovery"] }>("/api/prices/recovery?month=2026-11").then(
        ({ recovery }) => recovery,
      );
    const importRows = (rows: string) =>
      fetch(`${url}/api/prices/import`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: `date;product;price\n${rows}`,
          fileName: "recovery.csv",
        }),
      });

    const before = await overview();
    expect(before.asOf).toBe("2026-10-31");
    expect(before.priceRecovery.month).toBe("2026-11");
    expect(await recovery()).toEqual(before.priceRecovery);

    const identifiers = before.priceRecovery.products.map(({ identifier }) => identifier);
    expect(identifiers).toContain("ZZ0000000011");
    expect(identifiers).toContain("ZZ0000000029");
    const otherRows = identifiers.filter(
      (id) => id !== null && !["ZZ0000000011", "ZZ0000000029"].includes(id),
    );
    expect((await importRows(otherRows.map((id) => `2026-11-30;${id};100`).join("\n"))).ok).toBe(
      true,
    );
    expect((await recovery()).products).toHaveLength(2);

    expect((await importRows("2026-11-30;ZZ0000000011;")).status).toBe(400);
    expect((await recovery()).products).toHaveLength(2);
    const saved = await importRows("2026-11-30;ZZ0000000011;123,45");
    expect(saved.ok).toBe(true);
    expect(await saved.json()).toMatchObject({ rowsImported: 1, rowsRead: 1 });
    const grid = await get<{
      rows: { productId: string; prices: Record<string, { price: number }> }[];
    }>("/api/prices/grid");
    expect(
      grid.rows.find(({ productId }) => productId === "p-world-etf")?.prices["2026-11"]?.price,
    ).toBe(123.45);
    const partial = await overview();
    expect(partial.asOf).toBe("2026-11-30");
    expect(partial.priceRecovery.products.map(({ productId }) => productId)).toEqual([
      "p-mixed-etf",
    ]);
    expect(partial.stalePrices.map(({ productId }) => productId)).not.toContain("p-world-etf");
    expect(await recovery()).toEqual(partial.priceRecovery);

    expect((await importRows("2026-11-30;ZZ0000000029;52.25")).ok).toBe(true);
    expect((await overview()).priceRecovery.products).toEqual([]);
  });

  it("shows the number of the screen each one links to", async () => {
    await fetch(`${url}/api/sample-data`, { method: "POST" });
    const view = await get<OverviewView>("/api/overview");

    const performance = await get<PerformanceView>("/api/performance?scope=all");
    expect(view.keyNumbers.netWorth).toBe(performance.summary?.value);
    expect(view.keyNumbers.ytdTwr).toBe(performance.summary?.twr.ytd);
    const [previous, last] = performance.months.slice(-2);
    expect(view.keyNumbers.marketChange).toBeCloseTo(
      (last?.value ?? 0) -
        (previous?.value ?? 0) -
        ((last?.moneyIn ?? 0) - (previous?.moneyIn ?? 0)),
      6,
    );

    const list = await get<GoalListView>("/api/goal-list");
    expect(view.goals).toEqual(list.goals);
    expect(view.asOf).toBe(list.asOf);

    const independence = await get<IndependenceView>("/api/independence");
    expect(view.fi).toEqual(independence);
    expect(view.keyNumbers.fiWealth).toBe(independence.result?.wealthToday.total);

    const plan = await get<PlanVsActualView>("/api/plan-vs-actual");
    expect(view.plan.trackingStart).toBe(plan.trackingStart);
    expect(view.plan.latest).toEqual(plan.total.at(-1) ?? null);
    expect(view.plan.next).toEqual(
      plan.next &&
        (({ goalId, goalName, slot, amount, wait, minTicket }) => ({
          goalId,
          goalName,
          slot,
          amount,
          wait,
          minTicket,
        }))(plan.next),
    );
    expect(view.stalePrices.every((price) => price.age.old)).toBe(true);
    for (const field of ["netWorth", "ranges", "cashFlow", "snapshots", "prices"])
      expect(view).not.toHaveProperty(field);
  });
});
