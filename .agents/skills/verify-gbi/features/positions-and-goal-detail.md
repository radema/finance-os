# Product Positions & Goal Detail

## Sub-features
- Product positions table (`Operations → Prices`) with clickable bucket links
- Goal detail page distinguishing current **Holdings** from **Allocation for future contributions**

## How to get to it (user POV)
- Navigate to `Operations → Prices` via the sidebar (`link "Prices"`).
- Click any goal name in the `Buckets` column of the Positions table to open that goal's detail page.

## Driving it with agent-browser
1. Open `Prices` and locate a product row with a goal in `Buckets` (e.g. `link "Holiday"`).
2. Click the goal link to navigate to `#/goals/detail/<goalId>`.
3. Verify both `heading "Holdings"` and `heading "Allocation for future contributions"` are rendered, along with links to `Setup → Allocation` (or `Pension`), `Product positions`, and `Record a buy`.

## Gotchas
- A pension goal's future allocation is managed in `Pension` (`#/pension`), not `Setup → Allocation`.
