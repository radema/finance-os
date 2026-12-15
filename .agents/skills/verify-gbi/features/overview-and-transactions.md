# Overview & Transactions

## Sub-features
- Overview dashboard KPIs and Operational card
- **Record a deposit** entry point (opens Cash movements with `Contribution` selected)
- **Record a buy** entry point (opens Add transaction with `Buy` selected)

## How to get to it (user POV)
- Open `http://127.0.0.1:4186/` (`Overview`).
- Click `Record a deposit` or `Record a buy` in the Operational card, or navigate to `Operations → Transactions` and use the top action buttons.

## Driving it with agent-browser
1. On Overview, click `link "Record a deposit"`.
2. On Transactions, verify `combobox "Type"` in Cash movements is `Contribution`.
3. Fill `textbox "Amount (€)"` in Cash movements, click `button "Add cash movement"`, and verify the new row and updated `Cash by bucket` balance.
4. Click `button "Record a buy"`, fill `textbox "Amount (€)"` in Add transaction, click `button "Add transaction"`, and verify the new `Buy` row appears in the Transactions table.

## Gotchas
- On an empty `GBI_DATA_DIR`, load the sample data first (`button "Load the sample data"`), otherwise no goals or products exist for the forms.
- Buying without sufficient bucket cash triggers a `window.confirm` funding prompt; record a deposit first or handle the dialog.
