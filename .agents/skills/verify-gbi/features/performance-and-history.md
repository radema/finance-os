# Scoped Performance & Goal History

## Sub-features
- Opening Performance pre-scoped to a specific goal (`?scope=bucket:<goalId>`)
- Preserving selected scope across browser reload / saved links
- Navigating to Goal history from Goal detail or scoped Performance

## How to get to it (user POV)
- From a goal's detail page, click `Performance` or `Goal history` in the top navigation bar.

## Driving it with agent-browser
1. On a goal's detail page, click `link "Performance"`.
2. Verify URL contains `?scope=bucket%3A<goalId>` and `combobox "Scope"` has that goal selected.
3. Run `agent-browser reload`, wait for load, and verify `combobox "Scope"` still has that goal selected.
4. Click `link "Goal history"` and verify `heading "Goal history"` renders.

## Gotchas
- Goal history shows all goals together; it does not currently filter to a single goal via query param.
