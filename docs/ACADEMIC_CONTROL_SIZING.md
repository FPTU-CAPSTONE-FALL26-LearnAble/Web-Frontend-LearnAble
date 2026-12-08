# Lecturer and Examiner control sizing

The web-only contract lives in `src/features/shared/academic-controls.css`.
Both role themes import it. Do not change canonical shared primitives or root
font/spacing tokens to adjust the density of these two workbenches.

- Buttons, icon actions, single-line inputs and select triggers: 44px high at
  default text scale, 14px text, compact horizontal padding.
- Icon actions: 44px wide. Text actions and fields keep their content/layout
  width; making every control the same width would waste space.
- The 44px accessible hit target and user text scaling remain supported.
- Textareas, checkboxes, radio buttons, file inputs, question tiles, settings
  rows, answer options and seat-map cards keep their dedicated layout.
- Custom native action buttons should use `inline-flex`; searchable select
  buttons should expose `role="combobox"`. Prefer canonical primitives.
- Portalled dialogs, sheets and Radix poppers receive the contract only while
  a Lecturer or Examiner shell is mounted. The CSS does not mutate `body`,
  root tokens, other role themes, or the desktop shared component API.

## Regression check

With Vite running at localhost:5173:

```sh
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=controls open http://localhost:5173/scripts/fixtures/academic-controls.html --browser chrome
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=controls run-code --filename scripts/verify-academic-controls.js
npx --yes --package @playwright/cli@0.1.25 playwright-cli -s=controls close
```

The isolated fixture renders real primitives/themes without authentication,
API calls or student data. It measures desktop/mobile boxes, portalled
controls, 200% text scaling and unchanged Staff/Admin/Student dimensions.
The GitHub workflow runs it for PRs and pushes to develop. Repository admins
can require the `control-sizing` check in branch protection; the workflow
alone cannot prevent someone bypassing checks or deleting this contract.

When merging shared UI changes, retain both theme imports and run this check.
Do not replace scoped rules with global `button`, `input` or `select` rules.
