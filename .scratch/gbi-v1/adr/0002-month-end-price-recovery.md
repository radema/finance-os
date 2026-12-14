# Month-end price recovery

Overview tracks missing prices for the previous calendar month using the app clock.
This check looks for a price record for that specific month. Provider freshness uses the
age of the latest close. The valuation month still follows the latest month
with prices, so Overview can advance while some products use earlier prices.

Overview and the contextual Prices view use the same gap calculation. The
recovery form uses the existing long CSV import. It offers a row when the
importer's ISIN, ticker and name precedence resolves an identifier uniquely to
the selected product. Semicolons let the row accept decimal commas and points.
