import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { GoalListView } from "../../engine/goalViews.ts";
import type { Goal, GoalInput } from "../../engine/schemas.ts";
import { PRIORITIES } from "../../engine/schemas.ts";
import { api, messageOf, useLoad } from "../api.ts";
import { copyOfGoal } from "../duplicate.ts";
import { checkFields, type Rule } from "../formErrors.ts";
import { centsToEuros, eurosToCents, fractionToPercent, percentToFraction } from "../forms.ts";
import { TermPopover } from "../glossary/TermPopover.tsx";
import { GoalChip } from "../goals/GoalChip.tsx";
import { currentMonth, formatEuro, formatPercent } from "../money.ts";
import { RowActions, useRowEditor } from "../rowEditor.tsx";
import { useFormErrors } from "../useFormErrors.ts";
import { type GoalDraft, goalCreation } from "./goalCreation.ts";
import { fromMonthInForce, monthlyInForce, valuationMonth } from "./goalPlan.ts";
import {
  Alert,
  Card,
  CheckField,
  ConfirmButton,
  NumberField,
  PriorityTag,
  RequiredLegend,
  Resource,
  SelectField,
  TextField,
} from "./ui.tsx";

type Form = GoalDraft;

const emptyForm = (): Form => ({
  name: "",
  priority: "Need",
  target: "",
  targetYear: String(new Date().getFullYear() + 5),
  contributionGrowth: "2",
  minProb: "",
  countsTowardFi: false,
  monthly: "",
  fromMonth: currentMonth(),
});

const LABELS = {
  name: "Name",
  target: "Target",
  targetYear: "Target year",
  contributionGrowth: "Yearly growth",
  minProb: "Required probability",
  monthly: "Monthly amount",
  fromMonth: "Plan start",
};
type FormKey = keyof typeof LABELS;
// The API names these in cents; the form holds euros.
const API_KEYS: Record<string, FormKey> = { targetCents: "target", monthlyCents: "monthly" };

const rulesOf = (editing: boolean): Partial<Record<FormKey, Rule>> => ({
  name: "text",
  target: "number",
  targetYear: "number",
  contributionGrowth: "number",
  minProb: "optionalNumber",
  ...(editing ? {} : { monthly: "optionalNumber" as const }),
});

const toForm = (g: Goal): Form => ({
  name: g.name,
  priority: g.priority,
  target: centsToEuros(g.targetCents),
  targetYear: String(g.targetYear),
  contributionGrowth: fractionToPercent(g.contributionGrowth),
  minProb: g.minProb === null ? "" : fractionToPercent(g.minProb),
  countsTowardFi: g.countsTowardFi,
  monthly: "",
  fromMonth: currentMonth(),
});

const toInput = (f: Form): GoalInput => ({
  name: f.name,
  priority: f.priority as GoalInput["priority"],
  targetCents: eurosToCents(f.target),
  targetYear: f.targetYear.trim() === "" ? Number.NaN : Number(f.targetYear),
  contributionGrowth: percentToFraction(f.contributionGrowth),
  minProb: f.minProb.trim() === "" ? null : percentToFraction(f.minProb),
  countsTowardFi: f.countsTowardFi,
});

function PlanHistory({
  goal,
  month,
  reload,
}: {
  goal: Goal;
  /** The valuation month: the plan in force is the one for this month. */
  month: string | undefined;
  reload: () => void;
}) {
  const [fromMonth, setFromMonth] = useState(currentMonth());
  const [monthly, setMonthly] = useState("");
  const [error, setError] = useState<string>();
  const inForce = month === undefined ? undefined : fromMonthInForce(goal.plan, month);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(undefined);
      reload();
    } catch (failure) {
      setError(messageOf(failure));
    }
  };

  return (
    <Card
      title={`Plan history: ${goal.name}`}
      note="The plan in force for a month is the version with the latest start month up to that month."
    >
      {goal.plan.length === 0 ? (
        <p className="note">No plan yet: the monthly amount is 0. Add a version below.</p>
      ) : (
        <div className="table-scroll table-scroll-sticky">
          <table className="table">
            <thead>
              <tr>
                <th>From month</th>
                <th className="num">Monthly</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {goal.plan.map((version) => (
                <tr key={version.fromMonth}>
                  <td>
                    {version.fromMonth}
                    {version.fromMonth === inForce ? (
                      <span className="sub"> in force now</span>
                    ) : null}
                  </td>
                  <td className="num">{formatEuro(version.monthlyCents)}</td>
                  <td className="row-actions">
                    <ConfirmButton
                      label="Delete"
                      confirmLabel="Delete version"
                      onConfirm={() =>
                        void run(() =>
                          api("DELETE", "/api/goal-plan", {
                            query: { goalId: goal.id, fromMonth: version.fromMonth },
                          }),
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <RequiredLegend />
      <form
        className="inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await api("PUT", "/api/goal-plan", {
              body: { goalId: goal.id, fromMonth, monthlyCents: eurosToCents(monthly) },
            });
            setMonthly("");
          });
        }}
      >
        <TextField
          label="New amount from month (YYYY-MM)"
          value={fromMonth}
          onChange={setFromMonth}
          required
        />
        <NumberField
          label="New monthly amount (EUR)"
          value={monthly}
          onChange={setMonthly}
          required
        />
        <button className="btn btn-primary" type="submit">
          Save plan version
        </button>
      </form>
      <Alert message={error} />
    </Card>
  );
}

export function GoalsTab({
  createOnly = false,
  onDone,
}: {
  createOnly?: boolean;
  onDone?: () => void;
} = {}) {
  const goals = useLoad<Goal[]>("/api/goals?includeArchived=true");
  const valuation = useLoad<GoalListView>("/api/goal-list");
  const recovery = useSyncExternalStore(goalCreation.subscribe, goalCreation.get, () => undefined);
  const [form, setForm] = useState<Form>(() => recovery?.draft ?? emptyForm());
  const savingRef = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [saving, setSaving] = useState(false);

  const [selected, setSelected] = useState<string>();
  const { errors, alert, reject, fail, clear } = useFormErrors<FormKey>(LABELS, API_KEYS);
  const editor = useRowEditor<Goal>({
    load: (g, isCopy) =>
      setForm(isCopy ? { ...toForm(copyOfGoal(g)), monthly: monthlyText(g) } : toForm(g)),
    clear,
  });
  const { editing, copying } = editor;
  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm({ ...form, [key]: value });
    clear(key as FormKey);
  };

  const reset = () => {
    setForm(emptyForm());
    editor.stop();
  };
  useEffect(() => {
    if (recovery?.goalId && recovery.status !== "uncertain") {
      goals.reload();
      valuation.reload();
    }
  }, [recovery?.goalId, recovery?.status, goals.reload, valuation.reload]);

  const save = async () => {
    if (savingRef.current || recovery?.status === "saving") return;
    savingRef.current = true;
    setSaving(true);
    try {
      const problems = checkFields(form, rulesOf(editing !== undefined), LABELS);
      if (Object.keys(problems).length > 0) return reject(problems);
      if (editing) {
        await api("PUT", "/api/goals", { body: { id: editing.id, ...toInput(form) } });
        clear();
        reset();
        goals.reload();
      } else {
        await goalCreation.save(
          form,
          toInput(form),
          form.monthly.trim() === "" ? undefined : eurosToCents(form.monthly),
        );
        const result = goalCreation.get();
        if (result?.status === "complete" && mounted.current) {
          setSelected(result.goalId);
          goalCreation.clear();
          clear();
          reset();
          goals.reload();
          valuation.reload();
          if (createOnly) onDone?.();
        }
      }
    } catch (failure) {
      fail(failure);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const cancel = () => {
    if (savingRef.current || recovery?.status === "saving") return;
    if (recovery?.goalId) goalCreation.clear();
    if (createOnly) onDone?.();
    else if (!recovery || recovery.goalId) reset();
  };
  const remove = async (id: string) => {
    try {
      await api("DELETE", "/api/goals", { query: { id } });
      clear();
      if (editing?.id === id) reset();
      if (selected === id) setSelected(undefined);
      goals.reload();
    } catch (failure) {
      fail(failure);
    }
  };
  const archive = async (goal: Goal) => {
    try {
      await api("POST", "/api/goals/archive", { body: { id: goal.id, archived: !goal.archived } });
      clear();
      goals.reload();
      valuation.reload();
    } catch (failure) {
      fail(failure);
    }
  };

  const month = valuation.data ? valuationMonth(valuation.data.asOf) : undefined;
  // The slot comes from the goal list: it colours goals in creation order, not by name.
  const slotOf = (id: string) => valuation.data?.goals.find((row) => row.id === id)?.slot;
  // A copy keeps the plan: its monthly amount in force becomes the first version of the new goal.
  const monthlyText = (g: Goal) => {
    const cents = month === undefined ? 0 : monthlyInForce(g.plan, month);
    return cents > 0 ? centsToEuros(cents) : "";
  };
  return (
    <>
      <Card title={editing ? "Edit goal" : "Add goal"} motif="target">
        <RequiredLegend />
        <form
          ref={editor.formRef}
          className="form-grid"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset disabled={!!recovery} style={{ display: "contents" }}>
            <TextField
              label="Name"
              value={form.name}
              onChange={(v) => set("name", v)}
              error={errors.name}
              required
            />
            <SelectField
              label="Priority"
              value={form.priority}
              onChange={(v) => set("priority", v)}
              options={PRIORITIES.map((value) => ({ value, label: value }))}
            />
            <NumberField
              label={
                <>
                  Target in <TermPopover term="real">today’s euros</TermPopover> (EUR)
                </>
              }
              value={form.target}
              onChange={(v) => set("target", v)}
              error={errors.target}
              required
            />
            <TextField
              label="Target year"
              value={form.targetYear}
              onChange={(v) => set("targetYear", v)}
              error={errors.targetYear}
              hint="Due on 31 December of this year."
              required
            />
            <NumberField
              label="Yearly growth of the contribution (%)"
              value={form.contributionGrowth}
              onChange={(v) => set("contributionGrowth", v)}
              error={errors.contributionGrowth}
              required
            />
            <NumberField
              label={
                <>
                  <TermPopover term="required">Required probability</TermPopover> (%)
                </>
              }
              value={form.minProb}
              onChange={(v) => set("minProb", v)}
              error={errors.minProb}
              hint="Empty: use the default for the priority."
            />
            <CheckField
              label="Counts towards financial independence"
              checked={form.countsTowardFi}
              onChange={(v) => set("countsTowardFi", v)}
            />
          </fieldset>
          {editing ? null : (
            <fieldset disabled={!!recovery} style={{ display: "contents" }}>
              <NumberField
                label="Monthly amount (EUR)"
                value={form.monthly}
                onChange={(v) => set("monthly", v)}
                error={errors.monthly}
                hint="Optional. Change it later on the plan history."
              />
              <TextField
                label="Plan starts (YYYY-MM)"
                value={form.fromMonth}
                onChange={(v) => set("fromMonth", v)}
                error={errors.fromMonth}
              />
            </fieldset>
          )}
          <div className="actions">
            <button
              className="btn btn-primary"
              type="submit"
              disabled={
                saving ||
                recovery?.status === "saving" ||
                recovery?.status === "complete" ||
                recovery?.status === "planConflict"
              }
            >
              {editing
                ? "Save goal"
                : recovery?.goalId
                  ? "Retry original plan"
                  : recovery
                    ? "Retry"
                    : "Add goal"}
            </button>
            {editing || copying || createOnly || recovery?.goalId ? (
              <button
                className="btn btn-quiet"
                type="button"
                onClick={cancel}
                disabled={saving || recovery?.status === "saving"}
              >
                {recovery?.goalId ? "Exit and keep goal" : "Cancel"}
              </button>
            ) : null}
          </div>
        </form>
        {recovery ? (
          <p className="note" role="status">
            {recovery.status === "saving"
              ? "Saving goal and plan…"
              : recovery.status === "complete"
                ? "The goal and initial plan were saved. Later plan changes remain in place. Exit to continue."
                : recovery.status === "planConflict"
                  ? "The goal is saved. The original plan was not saved because this month already has a plan. Exit to keep the goal and review its plan history."
                  : recovery.goalId
                    ? "The goal is saved, but the plan could not be confirmed. Retry sends the original plan again. Exit keeps the goal; the plan may already be saved. You can change it in plan history."
                    : "The result is uncertain. Retry the original goal before starting another."}
          </p>
        ) : null}
        <Alert message={recovery?.error ?? alert} />
      </Card>

      {!createOnly ? (
        <Card title="Goals">
          <Resource loaded={goals}>
            {(list) =>
              list.length === 0 ? (
                <p className="note">No goals yet. Add the first one above.</p>
              ) : (
                <div className="table-scroll table-scroll-sticky">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Priority</th>
                        <th className="num">Target</th>
                        <th className="num">Year</th>
                        <th className="num">Monthly now</th>
                        <th className="num">Growth</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((g) => {
                        const slot = slotOf(g.id);
                        return (
                          <tr key={g.id}>
                            <td>
                              {slot === undefined ? (
                                g.name
                              ) : (
                                <GoalChip id={g.id} name={g.name} slot={slot} />
                              )}
                            </td>
                            <td>
                              <PriorityTag priority={g.priority} />
                            </td>
                            <td className="num">{formatEuro(g.targetCents)}</td>
                            <td className="num">{g.targetYear}</td>
                            <td className="num">
                              {month === undefined ? "" : formatEuro(monthlyInForce(g.plan, month))}
                            </td>
                            <td className="num">{formatPercent(g.contributionGrowth)}</td>
                            <RowActions
                              row={g}
                              editor={editor}
                              editable={!recovery}
                              noun="goal"
                              onDelete={() => void remove(g.id)}
                              before={
                                <>
                                  <button
                                    className="btn btn-quiet"
                                    type="button"
                                    onClick={() => void archive(g)}
                                  >
                                    {g.archived ? "Reopen" : "Archive"}
                                  </button>
                                  <button
                                    className="btn btn-quiet"
                                    type="button"
                                    onClick={() => setSelected(g.id)}
                                  >
                                    Plan
                                  </button>
                                </>
                              }
                            />
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Resource>
        </Card>
      ) : null}

      {!createOnly && goals.data?.find((g) => g.id === selected) ? (
        <PlanHistory
          key={selected}
          month={month}
          goal={goals.data.find((g) => g.id === selected) as Goal}
          reload={goals.reload}
        />
      ) : null}
    </>
  );
}
