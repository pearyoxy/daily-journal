# Pre-flight critic: 2026-12-09-daily-journal-pwa.md

Reviewed: `docs/plans/2026-12-09-daily-journal-pwa.md`, `GLOSSARY.md`, ADR-0001, research note, and the referenced paths in `~/Projects/monthly-ledger`. Every cited ledger path exists. Two pattern sources are incomplete (see A4).

**Overall: FAIL.** There are 7 BLOCKING items. All can be fixed by editing the plan text; none needs new scope.

## 1. Acceptance Criteria coverage

| # | Criterion | Verdict | Evidence / gap |
|---|-----------|---------|----------------|
| 1 | Opens offline, Today tab, Note input focused | Partial | Offline is covered by the T1 e2e and the T2 airplane-mode check. Focus is required by Global Constraints but appears in no T3 checklist item. The iOS focus behaviour it relies on is unverified (A9). |
| 2 | Scribble in Thai (or explained) | Met | Covered by T2 probe (a) and its fallback line. |
| 3 | Notes add/edit/delete/star, back-fill, no future, Mood, Streak | Met | Covered by the T3 unit and component tests. Gap: editing a Note to empty text is unspecified (B6). |
| 4 | Plan levels, link, tick, drop, Area; Today shows Week Tasks | Met | Covered by the T4 tests and the T3 render of `WeekTasksCard`. |
| 5 | Week view and Month view contents | Partial | T5 has only navigation tests. No test checks that the chips show Moods, or that Starred Notes, Tasks, the calendar tint and the summary render. |
| 6 | Reviews save; Carry Over; badge in its window | Partial | The badge's scope is undefined (B7). The badge has unit tests only and no test that it renders on the tab. |
| 7 | Search Thai and English | Met | Covered by the T6 unit tests. |
| 8 | December onboarding offers 2027 and January, and can be skipped | Met | Covered by the T6 tests. It is only usable on the device after the T8 deploy (A2). |
| 9 | UI switches fully TH/EN; years always ค.ศ. | Partial | T1 tests only that the tab labels switch and that the key sets match. Nothing tests date formatting per language or catches hard-coded strings. The ledger code being copied hard-codes Thai (A5). |
| 10 | Backup to Drive, Restore, 30-day reminder | Met (at risk) | Covered by T2 probe (b)(c), the T7 tests and T8 acceptance. Integrity hole: B6. |
| 11 | Zero foreign requests; no secrets | Partial | The network check is in T8. The secrets gate cannot pass as written (B2). |
| 12 | Live by 2026-12-31 | Met (at risk) | T8 milestone is 12-28. See A1–A3. |

## 2. BLOCKING

**B1. Tasks 2 and 8 are set to `mew-worker` / `subagent`, but both need the owner.** They involve the secret card token, the owner creating the repo, the iPad probe and owner acceptance. A subagent cannot run any of these with the owner. The ledger ran the same steps as `(session model) | inline` (ledger plan line 162/167/169).
*Fix:* set Task 2 to inline. Split Task 8 into two parts:
- 8a, subagent: README and the Playwright network check;
- 8b, inline: final deploy and on-iPad acceptance, blocked by 8a.

**B2. The token gate can never pass.** The plan itself contains the literal string `github_pat_` (lines 192 and 308). It is committed in pre-execute setup, so `git log -p --all | grep -c github_pat_` ≥ 1 and `grep -r github_pat_ .` will always find a match.
*Fix:* match only real tokens, e.g. `grep -rE 'github_pat_[A-Za-z0-9_]{20,}'` (same pattern for `git log -p --all`), with `--exclude-dir=node_modules`.

**B3. `src/domain/dates.ts` has no owner, and two parallel tasks need it.** T3 ("local-date helpers") and T4 (Week key and ISO week tests) run in parallel and both need the helpers. T3 also calls `weekOf(day)`. T5, T6 and T7 consume them too.
*Fix:* Task 1 owns and implements all date helpers with tests:
- `todayLocal`, `addDays`, `weekOf` (Monday), `isoWeek`, month and year steppers;
- language-parametrised formatters for the date, the Week label and the month label.

Move T4's Week-key and ISO-week checklist into T1. T3 and T4 only consume these helpers.

**B4. Parallel tasks must edit shared shell files that nobody owns.**
- `src/i18n/th.ts` and `en.ts`: T3, T4 and T7 all append their blocks at the same place, which guarantees merge conflicts.
- Today screen: T7 must mount the reminder banner "on the Today tab" while T3 owns `src/ui/today/`. Later, T6 adds the 🔍 button to the T3 header and T5 adds a Day-open entry. T5 and T6 run in parallel.
- `App.tsx` / routing: T5 needs the Review and Year Review routes and T6 needs Search and the onboarding overlay. They run in parallel.
- `TabBar`: T5 adds the badge.
- `SettingsScreen.tsx`: T7 must remove the ProbeSection import, and T4 and T7 sections must be mounted.

*Fix:* Task 1 creates all of the following, each as a stub owned by the later task:
- every mount point: `<BackupReminder/>` in the Today stub, a 🔍 button that routes to `#/search`, routes for search, onboarding, review and day, the `TabBar` badge prop, and all Settings sections already imported;
- the i18n blocks, either pre-placed per task (`// T3`, `// T4` …) in both dictionaries, or as per-task files `src/i18n/keys/t3.ts` spread into `th`/`en`.

State that a task may edit a stub owned by another task only at its marked mount point.

**B5. The "open this Day on Today" contract is not defined.** T5 (Day chips, calendar) and T6 (search results) both need it, in parallel, and each would invent its own state or route.
*Fix:* define it in T1 or T3. For example, the hash route `#/day/YYYY-MM-DD` opens Today on that Day; a future date or bad input falls back to today. T5 and T6 only link to it.

**B6. Normal use can produce a Backup that Restore rejects.** T7 rejects any `parentId` or `carriedFromId` that dangles. But T4 allows Delete on any item, including a Year Goal that has child Month Goals or an item that was carried. The owner's own file would then fail validation, and that is the main data-loss risk. There are two more gaps of the same kind:
- editing a Note to empty text is not forbidden, although validation requires non-empty text;
- "unused Area" is not defined for `carried`/`dropped` items.

*Fix:*
- T4: in the same transaction as a delete, clear the children's `parentId` and the copies' `carriedFromId`, with a test.
- T4: an Area counts as used if any PlanItem of any status references it.
- T3: Save is disabled when the edited text is empty after trim, with a test.
- T7: add a round-trip test seeded after a parent delete.

**B7. The "Time to review" badge window is ambiguous.** "From Sunday onwards … until that period's Review is saved" implies every unreviewed past Week, Month and Year keeps the badge on forever, including periods before first use. A worker has to answer:
- Does the badge cover only the current period, or also the previous one (e.g. Monday after an unreviewed Week)? How far back?
- Are periods ending before `firstUseAt` ignored?
- Which Review does tapping the badged tab open when several are due?

*Fix:* specify the rule. For example: "the current period while in its window, plus the immediately previous period of each level, if it ended on or after `firstUseAt`'s date and its Review has no answer. Tapping opens the oldest due Review." Then make the T5 tests use that rule.

## 3. ADVISORY

**Dependencies, deadline and budget**
- **A1.** T7 is blocked by T2 (owner on the iPad). Only file delivery depends on the probe. Validation, Restore, the round-trip test and the reminder need only T1. *Fix:* unblock T7 after T1 and isolate the delivery mechanism in `src/ui/backup/fileDelivery.ts`, finalised after T2. This protects the high-risk task if the owner session slips.
- **A2.** Deploys happen only at T2 (12-12) and T8 (12-28). Backup to Drive, Restore and onboarding are therefore first exercised on the iPad on 12-28. Any defect then needs a fix plus a new owner-present push before 12-31. *Fix:* add an owner-present deploy checkpoint after T7 merges (~12-19). Book owner slots for 12-28 and a fallback on 12-30.
- **A3.** The budget of 28 subagent runs is below the worst case. Six subagent tasks with 2 fix rounds each, plus about 8 reviews and re-reviews, comes to about 38. *Fix:* recompute the budget, or state which reviews are inline.

**Ledger references and i18n**
- **A4.** The pattern sources are incomplete.
  - The ledger's `persist()` is in `src/db/meta.ts`, which requests it once ever via `persistRequested`, not in `src/ui/standalone.ts`.
  - The ledger's atomic Restore is in `src/db/backup.ts`, which is missing from T7's ownership.
  - *Fix:* add both paths, and say whether "persist() on standalone startup" means every startup or once, as in the ledger.
- **A5.** "Mirror the ledger" will leak Thai into English mode. The ledger's `dates.ts` hard-codes `th-TH-u-ca-gregory`, and `reminder.ts` `lastBackupLabel` returns literal Thai. *Fix:* require formatters that take the language (`th-TH-u-ca-gregory` / `en-GB`) and add an EN formatting test.
- **A6.** The probe strings "ทดสอบเครื่อง" and "ลองเขียนภาษาไทยด้วย Apple Pencil" break "every user-visible string comes from the dictionaries". *Fix:* exempt the probe explicitly.
- **A7.** GLOSSARY says Carry Over applies only to a Week Task or Month Goal. The plan offers it at all three levels and tests "Carry Over at each level". *Fix:* pick one and align the GLOSSARY or Task 5.

**Behaviour a worker would have to guess (exact questions)**
- **A8.** JS cannot tell a hardware Enter from the on-screen keyboard's Return. Does on-screen Return save or insert a newline? Should Enter be ignored while `isComposing`?
- **A9.** iOS WebKit generally ignores programmatic `focus()` outside a user gesture, so the keyboard does not appear. This is unverified, and AC1 "Note input focused" may be untestable on the device. *Fix:*
  - define the pass condition, e.g. `document.activeElement` is the textarea, or a caret is shown where iOS allows;
  - add a T3 test;
  - optionally add it to the T2 probe.
- **A10.** When the app is resumed after midnight, "today" goes stale: › stays disabled on the wrong Day and new Notes get yesterday's date. *Fix:* recompute on `visibilitychange`/`focus`, as in the ledger's `src/ui/useCurrentMonth.ts`.
- **A11.** Review autosave fires "on blur and when leaving the screen". iOS app switching may not fire `blur`. *Fix:* also save on `visibilitychange`/`pagehide`.
- **A12.** Week and Month views: may the user navigate into future periods? Are future Day chips and calendar cells disabled (Today forbids future Days)? Is "days elapsed" 0 for a future period? Do days before `firstUseAt` count as elapsed?
- **A13.** Week-label range format across months and years: is it "28 ธ.ค. 2026 – 3 ม.ค. 2027" or no years? Add the expected ISO numbers to the tests: 2026-12-28 → week 53, 2027-01-04 → week 1.
- **A14.** Onboarding:
  - Does "ข้าม / Skip" end onboarding or skip to the next step? (The T6 test implies it ends.)
  - If onboarding is first seen in January (e.g. a deploy slip), the rule targets February. Confirm with the owner.
  - What does Step 3's parent picker offer if Step 2 was skipped?
- **A15.** After Restore, what are `lastBackupAt`, `persisted` and `persistRequested`? The ledger rule is: `lastBackupAt` = the file's `exportedAt`, and the device's persist flags are kept. State it. "meta follows Global Constraints" does not define it.
- **A16.** Validation lacks these checks:
  - field types (string / boolean / number);
  - Review `id === level + ':' + period`;
  - unique `DayMood.date`;
  - `parentId` only on month items, pointing at a year item of the same year;
  - unique `meta` field types.

  *Fix:* add them to T7's list, each with a test.
- **A17.** Other unanswered questions:
  - "Plan this week" link: should the Plan tab open on the card's Week (for past Days) or on the current Week?
  - Average-Mood rounding at .5: round half up?
  - Is `PlanItem.order` scoped per level and period?
  - Is Note text stored trimmed?
  - Year Review "In December": where does its entry point appear, beyond the Month-view link?

**Coverage, copy and data hygiene**
- **A18.** Several global constraints have no checklist anywhere: the layout rules (640 px column, 44 px targets, 17 px input, safe-area insets), the plan soft hint, and Note focus. *Fix:* add the matching component or e2e items to T1, T3, T4 and T5.
- **A19.** Thai copy is missing for many strings: confirm dialogs, the Restore count confirmation, error messages, badge text, Settings section headings, and the Search placeholder. Workers will write it. *Fix:* add an owner copy review to T8 acceptance.
- **A20.** Probe files, test Notes and `firstUseAt` from the 12-12 install will carry into 2027 use. *Fix:* T8 states whether the owner removes and reinstalls the app (which clears data) before 2027-01-01, or keeps the data.
- **A21.** Dexie index strings are not specified. Schema v1 ships to the device at T2, and T3–T7 do not own `src/db/schema.ts`. *Fix:* list the indexes in the plan. Suggested:
  - `notes: 'id, date, starred, createdAt'`
  - `moods: 'date'`
  - `areas: 'id, order'`
  - `planItems: 'id, [level+period], parentId, carriedFromId, areaId'`
  - `reviews: 'id'`
  - `meta: 'id'`
- **A22.** Search uses a substring match on Thai. Text from Scribble and from the keyboard may differ in code points (e.g. ำ vs ํา). *Fix:* NFC-normalise both sides and add a test.
