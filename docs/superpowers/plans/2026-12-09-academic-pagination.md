# Lecturer / Examiner pagination

Use the existing workbench Pagination controls (10 / 25 / 50 rows). Client pagination follows filtering, resets on filter/context changes and clamps after deletion or refreshed data. Keep full arrays for selection, summary metrics, exports, seating maps and close/release policies. Use server paging where endpoints expose it.

1. Add a small reusable list paging hook with tests for next page, filter reset and shrinking results.
2. Cover assigned schedules, paper question selection, live rooms/candidates, schedule students/invigilators, gradebook results and notification management/history/recipient lists. Preserve existing paging in banks, materials, sealed packages, grading assignments, practice activities/attempts, schedule dashboard, integrity reviews, reports and activity logs.
3. Check secondary routed lists (accommodations/coding jobs); keep editable drafts when moving pages. Do not paginate the physical seating map, bounded dashboards, question options or static settings.
4. Run focused interaction tests, build, changed-file lint and required UI checks. Browser-check paging with isolated synthetic data; document unresolved baseline failures and the audit coverage.
5. Create a new feat branch, commit only related changes, push and open a PR to develop. Preserve unrelated MaterialAudioStudio edits.

## Audit outcome

| Screen/list | Result |
| --- | --- |
| Lecturer Exam Schedule (today / upcoming / past) | Independent paging for each group |
| Lecturer Exam Papers / Practice Papers | Paging after filters; totals and exports retain all matches |
| Lecturer / Examiner paper builder question selection | Paging after filters; paper/activation selections retained across pages |
| Examiner live room overview | Paging of active schedules; room count remains global |
| Examiner room monitoring candidates | Paging in List mode; full seating map and summary remain unchanged |
| Examiner schedule room Students / Invigilators | Separate paging; include/exclude draft selections retained |
| Examiner schedule candidate / invigilator selection | Separate paging; select-all still applies to all filtered candidates |
| Examiner shift grading lecturer selection | Paging after search; assignment plans retain all selected lecturers |
| Examiner Student results | API paging (10 / 25 / 50); global summary and release policy remain server-owned |
| Examiner answer review | Paging for long ordinary answer lists; SWR keeps its existing question navigation |
| Examiner accommodations | Paging after search; hidden rows stay mounted to preserve unsaved form drafts |
| Examiner coding jobs | Paging within the requested attempt |
| Lecturer / Examiner inbox | API paging, 20 notifications per page |
| Examiner notification history / recipient picker | API paging, 20 records per page; selected user IDs retained |
| Examiner notification recipients dialog | Paging of the fully fetched recipients |
| Lecturer attendance student list | **No pagination, explicitly requested by user**; full roster and search retained |
| Questions, materials, sealed packages, grading assignments, Practice activities/attempts, Examiner schedule dashboard, grading queue, integrity reviews, reports, activity log | Existing paging retained |
| Seating maps, bounded dashboard previews, static settings, question options, import warning scroll regions and evidence timeline with Show more | Preserve spatial/contextual presentation or existing progressive disclosure |
| Legacy PracticeSessions and ExamReadiness routes | Not routed by the current application; no new obsolete UI added |

Client paging slices only the display. It does not truncate selection scope, scoring totals, exports or close-room policy checks. The API wrappers preserve their existing default page sizes for other roles.

## Verification evidence

- Browser (isolated mocked API): Practice paper bank, Lecturer schedules, Lecturer inbox, Examiner live rooms and managed notification history moved to later pages. Recipient selection persisted from page 1 to page 2 and back. No API writes were issued.
- Browser at 390px: no horizontal document overflow; Previous / Next targets measured 44px tall.
- Unit regressions cover paging/clamping/filter reset, scored question selection across pages, Student results API page arguments and inbox API page arguments.
- Production build and changed-file ESLint pass. Full-repository checks are reported separately in the PR; this change does not assert a fully green baseline.
