import type { Goal, GoalInput } from "../../engine/schemas.ts";
import { ApiError, api, messageOf } from "../api.ts";

export interface GoalDraft {
  name: string;
  priority: string;
  target: string;
  targetYear: string;
  contributionGrowth: string;
  minProb: string;
  countsTowardFi: boolean;
  monthly: string;
  fromMonth: string;
}

type Attempt = {
  draft: GoalDraft;
  input: GoalInput;
  attemptId: string;
  goalId?: string;
  status: "saving" | "uncertain" | "planFailed" | "complete";
  error?: string;
};

let attempt: Attempt | undefined;
const listeners = new Set<() => void>();
const publish = (next: Attempt | undefined) => {
  attempt = next;
  for (const listener of listeners) listener();
};
export const goalCreation = {
  get: () => attempt,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  clear: () => publish(undefined),
  async save(draft: GoalDraft, input: GoalInput, monthlyCents: number | undefined) {
    if (attempt?.status === "saving") return;
    const current = attempt ?? {
      draft,
      input,
      attemptId: crypto.randomUUID(),
      status: "saving" as const,
    };
    publish({ ...current, draft, status: "saving", error: undefined });
    let goalId = current.goalId;
    try {
      if (!goalId) {
        const goal = await api<Goal>("POST", "/api/goals", {
          body: { ...current.input, attemptId: current.attemptId },
        });
        goalId = goal.id;
        publish({ ...current, draft, goalId, status: "saving" });
      }
      if (monthlyCents !== undefined) {
        await api("PUT", "/api/goal-plan", {
          body: { goalId, fromMonth: draft.fromMonth, monthlyCents },
        });
      }
      publish({ ...current, draft, goalId, status: "complete" });
    } catch (error) {
      if (
        !goalId &&
        error instanceof ApiError &&
        error.status !== undefined &&
        error.status >= 400 &&
        error.status < 500 &&
        error.status !== 409
      ) {
        publish(undefined);
        throw error;
      }
      publish({
        ...current,
        draft,
        goalId,
        status: goalId ? "planFailed" : "uncertain",
        error: messageOf(error),
      });
    }
  },
};
