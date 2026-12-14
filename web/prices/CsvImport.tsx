import { useRef, useState } from "react";
import type { PriceRecovery } from "../../engine/overviewView.ts";
import { api, type Loaded, messageOf } from "../api.ts";
import { FilePicker, PASTED_TEXT, shownFileName } from "../FilePicker.tsx";
import { TemplateButton } from "../import/TemplateButton.tsx";
import { Alert, Card, Field, Resource, SelectField } from "../setup/ui.tsx";
import { RECOVERY_CSV_DELIMITER, recoveryCsv } from "./model.ts";
import type { ImportResult } from "./types.ts";

const DELIMITERS = [
  { value: "auto", label: "Detect" },
  { value: ";", label: "Semicolon ;" },
  { value: ",", label: "Comma ," },
  { value: "\t", label: "Tab" },
];
const DECIMALS = [
  { value: "auto", label: "Detect" },
  { value: "comma", label: "Comma 1,5" },
  { value: "point", label: "Point 1.5" },
];
const DATES = [
  { value: "auto", label: "Detect" },
  { value: "iso", label: "YYYY-MM-DD" },
  { value: "dmy", label: "DD/MM/YYYY" },
  { value: "ym", label: "YYYY-MM" },
];
const LAYOUTS = [
  { value: "auto", label: "Detect" },
  { value: "long", label: "Long: date, product, price" },
  { value: "wide", label: "Wide: date, one column per product" },
];

type RecoveryLoad = Pick<Loaded<PriceRecovery>, "data" | "error" | "reload">;

function RecoveryProducts({
  recovery,
  pending,
  onPrepare,
}: {
  recovery: RecoveryLoad;
  pending: boolean;
  onPrepare: (identifier: string) => void;
}) {
  return (
    <Resource loaded={recovery}>
      {({ month, products }) =>
        products.length ? (
          <>
            <p className="note">
              Choose a product to prepare a CSV row. Fill in the price before importing.
            </p>
            <ul className="prices">
              {products.map(({ productId, name, identifier }) => (
                <li key={productId}>
                  {identifier === null ? (
                    <p className="note">
                      {name} needs a unique CSV identifier. Check its ISIN, ticker or name in Setup.
                    </p>
                  ) : (
                    <button
                      className="btn btn-quiet"
                      type="button"
                      disabled={pending}
                      onClick={() => onPrepare(identifier)}
                    >
                      Prepare CSV row for {name}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="note" role="status">
            All required prices for {month} are stored.
          </p>
        )
      }
    </Resource>
  );
}

/** Pasted or uploaded CSV prices: long or wide, with the parser settings. */
export function CsvImport({
  onImported,
  recoveryMonth,
  recovery,
}: {
  onImported: () => void;
  recoveryMonth?: string;
  recovery?: RecoveryLoad;
}) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string>(PASTED_TEXT);
  const [delimiter, setDelimiter] = useState("auto");
  const [decimal, setDecimal] = useState("auto");
  const [dateFormat, setDateFormat] = useState("auto");
  const [format, setFormat] = useState("auto");
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const csvField = useRef<HTMLTextAreaElement>(null);

  const updateText = (value: string, name: string) => {
    setText(value);
    setFileName(name);
    setResult(undefined);
    setError(undefined);
  };

  const prepare = (identifier: string) => {
    if (!recoveryMonth) return;
    if (text.trim() && !result && !window.confirm("Replace the current CSV draft?")) return;
    updateText(recoveryCsv(recoveryMonth, identifier), PASTED_TEXT);
    setDelimiter(RECOVERY_CSV_DELIMITER);
    setDecimal("auto");
    setDateFormat("iso");
    setFormat("long");
    csvField.current?.focus();
  };

  const run = async () => {
    setPending(true);
    try {
      const done = await api<ImportResult>("POST", "/api/prices/import", {
        body: { text, fileName, delimiter, decimal, dateFormat, format },
      });
      setResult(done);
      setError(undefined);
      onImported();
    } catch (failure) {
      setResult(undefined);
      setError(messageOf(failure));
    } finally {
      setPending(false);
    }
  };

  return (
    <Card
      title={
        recoveryMonth ? <>Recover {recoveryMonth} month-end prices</> : "Import prices from CSV"
      }
      note="Long: date, product (ISIN, ticker or name), price. Wide: a date column and one column per product. A CSV price replaces the price of that month."
    >
      {recovery ? (
        <RecoveryProducts recovery={recovery} pending={pending} onPrepare={prepare} />
      ) : null}
      <Field label="Paste the CSV text">
        <textarea
          disabled={pending}
          ref={csvField}
          rows={6}
          value={text}
          onChange={(event) => updateText(event.target.value, PASTED_TEXT)}
        />
      </Field>
      <FilePicker
        label="Or upload a file"
        disabled={pending}
        accept=".csv,.txt,text/csv,text/plain"
        fileName={shownFileName(fileName)}
        onChange={async (file) => {
          updateText(await file.text(), file.name);
        }}
      />
      <div className="form-grid">
        <SelectField
          label="Delimiter"
          value={delimiter}
          onChange={setDelimiter}
          options={DELIMITERS}
        />
        <SelectField
          label="Decimal mark"
          value={decimal}
          onChange={setDecimal}
          options={DECIMALS}
        />
        <SelectField
          label="Date format"
          value={dateFormat}
          onChange={setDateFormat}
          options={DATES}
        />
        <SelectField label="Layout" value={format} onChange={setFormat} options={LAYOUTS} />
      </div>
      <div className="actions">
        <button
          className="btn btn-primary"
          type="button"
          disabled={pending || text.trim() === ""}
          onClick={() => void run()}
        >
          Import prices
        </button>
        <TemplateButton kind="prices" />
      </div>
      <Alert message={error} />
      {result ? (
        <p className="note" role="status" data-testid="import-result">
          Saved {result.rowsImported} of {result.rowsRead} price rows.
          {result.unknownProducts.length > 0
            ? ` Skipped unknown products: ${result.unknownProducts.join(", ")}.`
            : ""}
        </p>
      ) : null}
    </Card>
  );
}
