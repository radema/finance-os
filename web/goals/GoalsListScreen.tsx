import { useState } from "react";
import type { GoalListView } from "../../engine/goalViews.ts";
import type { PlanVsActualView } from "../../engine/trackingViews.ts";
import { useLoad } from "../api.ts";
import { TermPopover } from "../glossary/TermPopover.tsx";
import { formatAmount, formatEuro, formatPercent } from "../money.ts";
import { GoalsTab } from "../setup/GoalsTab.tsx";
import { SampleCard } from "../setup/SampleCard.tsx";
import { Card, PriorityTag, Resource } from "../setup/ui.tsx";
import { gapText, MISSING } from "../tracking/model.ts";
import { GoalChip } from "./GoalChip.tsx";
import { pVsRequired } from "./outlook.ts";
import { StatusChip } from "./StatusChip.tsx";

/** Goals > List: one entry per goal with its priority, status, P against the required probability, and value against target. */
export function GoalsListScreen() {
  const [creating, setCreating] = useState(false);
  const list = useLoad<GoalListView>("/api/goal-list");
  const plan = useLoad<PlanVsActualView>("/api/plan-vs-actual");
  /** A goal's cumulative gap against its plan, in cents; undefined while loading or before tracking starts. */
  const gapOf = (goalId: string): number | undefined =>
    plan.data?.goals.find((goal) => goal.goalId === goalId)?.months.at(-1)?.gap;

  return (
    <>
      <div className="tag">Goals</div>
      {creating ? (
        <>
          <h1 className="title">New goal</h1>
          <GoalsTab
            createOnly
            onDone={() => {
              setCreating(false);
              list.reload();
            }}
          />
        </>
      ) : (
        <Resource loaded={list}>
          {({ asOf, goals, sampleAvailable }) => {
            const value = goals.reduce((sum, goal) => sum + goal.value, 0);
            const target = goals.reduce((sum, goal) => sum + goal.target, 0);
            return (
              <>
                <h1 className="title">Goals</h1>
                <button className="btn btn-primary" type="button" onClick={() => setCreating(true)}>
                  New goal
                </button>
                {goals.length > 0 ? (
                  <>
                    <p className="unit">
                      Value at the end of {asOf.slice(0, 7)}. Targets in{" "}
                      <TermPopover term="real">today’s euros</TermPopover>.
                    </p>
                    <h2 className="exhibit-title">
                      {`${goals.length} ${goals.length === 1 ? "goal holds" : "goals hold"} ${formatAmount(value)} against ${formatAmount(target)} of targets`}
                    </h2>
                  </>
                ) : null}

                {goals.length === 0 ? (
                  sampleAvailable ? (
                    <SampleCard onLoaded={list.reload} />
                  ) : (
                    <Card title="Goals">
                      <p className="note">
                        There are no goals yet.
                      </p>
                    </Card>
                  )
                ) : (
                  <Card title="Goals">
                    <GoalsList goals={goals} gapOf={gapOf} />
                  </Card>
                )}
              </>
            );
          }}
        </Resource>
      )}
    </>
  );
}

/** Each goal retains its detail link and labelled progress indicators at every width. */
export function GoalsList({
  goals,
  gapOf,
}: {
  goals: GoalListView["goals"];
  gapOf: (goalId: string) => number | undefined;
}) {
  return (
    <ul className="goals-list">
      {goals.map((goal) => {
        const share = goal.target > 0 ? goal.value / goal.target : undefined;
        const gap = gapOf(goal.id);
        return (
          <li key={goal.id} className="goals-list-entry">
            <div className="goals-list-heading">
              <GoalChip id={goal.id} name={goal.name} slot={goal.slot} />
              <span>
                <TermPopover term="need">Priority</TermPopover>: {" "}
                <PriorityTag priority={goal.priority} />
              </span>
            </div>
            <dl className="goals-list-details">
              <div>
                <dt>Status</dt>
                <dd>{goal.outlook ? <StatusChip status={goal.outlook.status} /> : "–"}</dd>
              </div>
              <div>
                <dt>
                  <TermPopover term="prob">P</TermPopover> vs{" "}
                  <TermPopover term="required">required</TermPopover>
                </dt>
                <dd>
                  {goal.outlook ? pVsRequired(goal.outlook.pSuccess, goal.outlook.requiredP) : "–"}
                </dd>
              </div>
              <div>
                <dt>Value</dt>
                <dd>
                  {formatAmount(goal.value)}
                  {goal.missingPrices ? (
                    <span className="sub-line"> A price is missing.</span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Target</dt>
                <dd>{formatAmount(goal.target)}</dd>
              </div>
              <div>
                <dt>Value vs target</dt>
                <dd>
                  {share === undefined ? (
                    "–"
                  ) : (
                    <span className="meter-cell">
                      <span className="meter" aria-hidden="true">
                        <span
                          className="meter-fill"
                          style={{
                            width: `${Math.min(share, 1) * 100}%`,
                            background: `var(--slot${goal.slot})`,
                          }}
                        />
                      </span>
                      {formatPercent(share)}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt>Plan gap</dt>
                <dd>
                  {gap === undefined ? (
                    MISSING
                  ) : (
                    <>
                      {formatEuro(gap)}
                      <span className="sub-line"> {gapText(gap)}</span>
                    </>
                  )}
                </dd>
              </div>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
