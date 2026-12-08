# Lecturer Self-Paced Practice Implementation Plan

**Goal:** Replace Lecturer scheduled-practice management with deployed self-paced activity APIs. Keep the existing route URL; leave student and examiner flows unchanged.

**Architecture:** Add a typed practice-activities API client using Page/PageSize pagination. Reuse the grading dialog with an explicit activity context. Compose the page from an activity form, server-paged activity list and per-attempt history. Use existing semantic UI primitives.

**Tech stack:** React, TypeScript, TanStack Query, Zod, Vitest.

- [ ] Write API and route regression tests for create (nullable duration), publish/unpublish revisions, pagination, repeated attempts and grading endpoints. Observe failures.
- [ ] Add API schemas matching live Swagger: activity, history nested result and existing grading schema; preserve scheduled APIs for other callers.
- [ ] Replace Lecturer page with self-paced list/create/edit/publish/unpublish. Only allow Published Practice papers. Omit roster, schedule, open/close, export and manual release controls absent from the new contract.
- [ ] Show paged history keyed by attemptId (same student may appear repeatedly), retain null scores, allow grading submitted attempts through practice-attempts endpoints. Invalidate activity history after saves.
- [ ] Lock duration/access scope/showAnswers after attempts exist; unpublish before editing. Preserve user input on errors and refresh revisions after concurrency conflicts.
- [ ] Update Lecturer sidebar label; keep URL compatibility. Run focused tests, changed-file lint, production build and browser checks; disclose live verification limits.
