import { afterEach, describe, expect, it, vi } from "vitest";
import type { GoalInput } from "../../engine/schemas.ts";
import { type GoalDraft, goalCreation } from "./goalCreation.ts";

const draft: GoalDraft = {
  name: "Home",
  priority: "Need",
  target: "1000",
  targetYear: "2035",
  contributionGrowth: "2",
  minProb: "",
  countsTowardFi: false,
  monthly: "10",
  fromMonth: "2026-01",
};
const input: GoalInput = {
  name: "Home",
  priority: "Need",
  targetCents: 100000,
  targetYear: 2035,
  contributionGrowth: 0.02,
  minProb: null,
  countsTowardFi: false,
};
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => {
  goalCreation.clear();
  vi.unstubAllGlobals();
});

describe("goal creation recovery", () => {
  it("retries a lost response with the original identity and details", async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("lost"))
      .mockResolvedValueOnce(response({ id: "goal" }))
      .mockResolvedValueOnce(response({}));
    vi.stubGlobal("fetch", fetch);
    await goalCreation.save(draft, input, 1000);
    expect(goalCreation.get()?.status).toBe("uncertain");
    await goalCreation.save({ ...draft, name: "Changed" }, { ...input, name: "Changed" }, 1000);
    const first = JSON.parse(fetch.mock.calls[0][1].body);
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual(first);
    expect(first.attemptId).toMatch(/^[\da-f-]{36}$/);
    expect(goalCreation.get()?.status).toBe("complete");
    goalCreation.clear();
    fetch.mockResolvedValueOnce(response({ id: "another" }));
    await goalCreation.save(draft, input, undefined);
    expect(JSON.parse(fetch.mock.calls[3][1].body).attemptId).not.toBe(first.attemptId);
  });

  it("retains pending work across subscribers and blocks overlapping submissions", async () => {
    let resolve!: (value: Response) => void;
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((done) => {
            resolve = done;
          }),
      )
      .mockResolvedValueOnce(response({}));
    vi.stubGlobal("fetch", fetch);
    const firstListener = vi.fn();
    const unsubscribe = goalCreation.subscribe(firstListener);
    const pending = goalCreation.save(draft, input, 1000);
    unsubscribe();
    const returningListener = vi.fn();
    const leave = goalCreation.subscribe(returningListener);
    await goalCreation.save(draft, input, 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(goalCreation.get()?.draft).toEqual(draft);
    resolve(response({ id: "goal" }));
    await pending;
    expect(goalCreation.get()).toMatchObject({ status: "complete", goalId: "goal" });
    expect(returningListener).toHaveBeenCalled();
    leave();
  });

  it("retries the exact plan after it was committed but its response was lost", async () => {
    const savedPlans: unknown[] = [];
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response({ id: "goal" }))
      .mockImplementation(async (_url, options) => {
        savedPlans.push(JSON.parse(options.body));
        if (savedPlans.length === 1) throw new Error("response lost");
        return response({});
      });
    vi.stubGlobal("fetch", fetch);
    await goalCreation.save(draft, input, 1000);
    expect(goalCreation.get()).toMatchObject({ status: "planFailed", goalId: "goal", draft });
    await goalCreation.save({ ...draft, monthly: "", fromMonth: "2027-01" }, input, undefined);
    expect(fetch.mock.calls.map((call) => call[0])).toEqual([
      "/api/goals",
      "/api/goal-plan",
      "/api/goal-plan",
    ]);
    expect(savedPlans).toEqual([
      { goalId: "goal", fromMonth: "2026-01", monthlyCents: 1000, attemptId: expect.any(String) },
      savedPlans[0],
    ]);
    expect(goalCreation.get()?.status).toBe("complete");
  });
  it("preserves the goal and reports a plan conflict", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(response({ id: "goal" }))
        .mockResolvedValueOnce(response({ error: "A plan already exists" }, 409)),
    );
    await goalCreation.save(draft, input, 1000);
    expect(goalCreation.get()).toMatchObject({ status: "planConflict", goalId: "goal" });
  });
});
