import { useEffect, useState } from "react";
import type { PriceRecovery } from "../../engine/overviewView.ts";
import { monthSchema } from "../../engine/schemas.ts";
import { api, messageOf, useLoad } from "../api.ts";
import { hashParams } from "../hashQuery.ts";
import { formatUnitPrice } from "../money.ts";
import { Alert, Card, ProductTag, Resource } from "../setup/ui.tsx";
import { CsvImport } from "./CsvImport.tsx";
import { MonthGrid } from "./MonthGrid.tsx";
import { canRefetch, sourceOptions } from "./model.ts";
import { OnlinePrices } from "./OnlinePrices.tsx";
import { Positions } from "./Positions.tsx";
import { PriceFreshnessPill } from "./PriceFreshnessPill.tsx";
import type { FetchResult, PriceOverviewRow, PriceSource } from "./types.ts";

const SOURCE_LABEL: Record<PriceSource, string> = {
  provider: "Provider",
  csv: "CSV",
  manual: "Manual",
};

const recoveryMonthFromHash = () => monthSchema.safeParse(hashParams().get("month")).data;

/** Operations > Prices: source and last price per product, month-end grid, CSV import, positions. */
export function PricesScreen() {
  const [recoveryMonth, setRecoveryMonth] = useState(recoveryMonthFromHash);
  useEffect(() => {
    const onChange = () => setRecoveryMonth(recoveryMonthFromHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return <PriceContent key={recoveryMonth} recoveryMonth={recoveryMonth} />;
}

function PriceContent({ recoveryMonth }: { recoveryMonth?: string }) {
  const overview = useLoad<
    PriceOverviewRow[] | { rows: PriceOverviewRow[]; recovery: PriceRecovery }
  >(recoveryMonth ? `/api/prices/recovery?month=${recoveryMonth}` : "/api/prices/overview");
  const status = overview.data;
  const rows = { ...overview, data: Array.isArray(status) ? status : status?.rows };
  const recovery = {
    ...overview,
    data: overview.error || Array.isArray(status) ? undefined : status?.recovery,
  };
  // A bump of this key makes the grid load again after an import or a typed price.
  const [gridKey, setGridKey] = useState(0);
  const [error, setError] = useState<string>();
  // A bump of this key makes the review list load again after a re-fetch of one product.
  const [reviewKey, setReviewKey] = useState(0);

  const setSource = async (productId: string, priceSource: string) => {
    try {
      await api("PUT", "/api/prices/source", { body: { productId, priceSource } });
      setError(undefined);
      overview.reload();
    } catch (failure) {
      setError(messageOf(failure));
    }
  };
  // An explicit re-fetch of one product: a provider price replaces a manual one of the same month.
  const refetch = async (productId: string) => {
    try {
      await api<FetchResult>("POST", "/api/prices/fetch", { body: { productId } });
      setError(undefined);
    } catch (failure) {
      setError(messageOf(failure));
    }
    setReviewKey((key) => key + 1);
    changed();
  };
  const changed = () => {
    overview.reload();
    setGridKey((key) => key + 1);
  };

  return (
    <>
      <div className="tag">Operations</div>
      <h1 className="title">Prices</h1>

      {recoveryMonth ? (
        <CsvImport recoveryMonth={recoveryMonth} onImported={changed} recovery={recovery} />
      ) : null}
      <Card title="Price source per product" motif="entries">
        <Resource loaded={rows}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="note">No products yet. Add a product in Setup first.</p>
            ) : (
              <div className="table-scroll">
                <table className="table price-sources">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Source</th>
                      <th className="num">Last price</th>
                      <th>Price date</th>
                      <th>Freshness</th>
                      <th>Fetch</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.productId}>
                        <td>
                          {row.name} <ProductTag regime={row.regime} />
                        </td>
                        <td>
                          <select
                            aria-label={`Source of ${row.name}`}
                            value={row.priceSource}
                            onChange={(event) => void setSource(row.productId, event.target.value)}
                          >
                            {sourceOptions(row).map((source) => (
                              <option key={source} value={source}>
                                {SOURCE_LABEL[source]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="num">
                          {row.lastPrice ? formatUnitPrice(row.lastPrice.price) : "No price"}
                        </td>
                        <td>{row.lastPrice?.priceDate ?? "–"}</td>
                        <td>
                          <PriceFreshnessPill age={row.age} />
                        </td>
                        <td className="row-actions">
                          {canRefetch(row) ? (
                            <button
                              className="btn btn-quiet"
                              type="button"
                              aria-label={`Re-fetch ${row.name}`}
                              onClick={() => void refetch(row.productId)}
                            >
                              Re-fetch
                            </button>
                          ) : (
                            "–"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Resource>
        <Alert message={error} />
      </Card>

      {/* Both counters start at 0 and bump together: the name in each key keeps the cards apart. */}
      <OnlinePrices key={`review-${reviewKey}`} onChanged={changed} />
      <MonthGrid key={`grid-${gridKey}`} onChanged={overview.reload} />
      {!recoveryMonth ? <CsvImport onImported={changed} /> : null}
      <Resource loaded={rows}>
        {(rows) => <Positions products={rows} onSaved={overview.reload} />}
      </Resource>
    </>
  );
}
