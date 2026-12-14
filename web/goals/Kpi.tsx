import type { ReactNode } from "react";

/**
 * A KPI card: label, value and an optional note. A goal's dot before the label takes the page's `--slot`. With an
 * `href` the whole card is a link to the screen that explains the number.
 */
export function Kpi({
  id,
  label,
  value,
  note,
  action,
  href,
}: {
  id?: string;
  label: ReactNode;
  value: string;
  note?: ReactNode;
  action?: ReactNode;
  href?: string;
}) {
  const text = (
    <>
      <div className="kpi-value">{value}</div>
      {note ? <p className="sub">{note}</p> : null}
    </>
  );
  // The link wraps value and note only: a term button in the label cannot sit inside an <a>.
  return href ? (
    <div className="kpi kpi-link" id={id}>
      <div className="kpi-label">{label}</div>
      <a className="kpi-main" href={href}>
        {text}
      </a>
      {action}
    </div>
  ) : (
    <div className="kpi" id={id}>
      <div className="kpi-label">{label}</div>
      {text}
      {action}
    </div>
  );
}
