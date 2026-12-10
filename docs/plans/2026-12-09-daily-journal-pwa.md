# Daily Journal PWA ("บันทึก") — v1

## Goal

An offline-first web app that the owner installs on their **iPad** Home Screen. They use it every day to:
- write short Notes (typed, or handwritten with Apple Pencil Scribble),
- rate the Day's Mood and Star key events,
- keep a Plan of Year Goals, Month Goals and Week Tasks,
- do short Week, Month and Year Reviews that connect the Plan to what actually happened.

The UI is Thai or English (switchable). It must be ready by **2026-12-31** so the owner can set 2027 Year Goals and start real use on **2027-01-01**.

Vocabulary: `GLOSSARY.md`. Decision: ADR-0001 (single iPad, on-device storage, Backup to Google Drive via Files). Platform facts: `docs/research/2026-12-09-ipad-pencil-and-google-drive.md`.

**Reference implementation:** the sibling app `~/Projects/monthly-ledger` (delivered 2026-12, same owner, same stack, same hosting). Workers read it, and copy its patterns where this plan says "as in the ledger", instead of re-deriving them. Pattern sources:
- PWA setup, standalone banner, update prompt, `persist()`: `src/ui/{StandaloneBanner,UpdatePrompt,standalone}.ts(x)`, `vite.config.ts`
- local dates: `src/domain/dates.ts`, `src/domain/todayLocal.tz.test.ts`
- Backup/Restore + reminder: `src/domain/{backup,reminder}.ts`, `src/ui/backup/`, `src/ui/settings/`; its ADR-0003; `docs/research/2026-12-07-ios-pwa-local-storage.md`
- deploy workflow: `.github/workflows/deploy.yml`, `package.json` scripts, `scripts/check-*.mjs`, `e2e/`

## Deliverable format

Code in `~/Projects/daily-journal`, deployed as a static site to GitHub Pages at `https://pearyoxy.github.io/daily-journal/` from a **public** repo `pearyoxy/daily-journal`. The code is public; journal data never leaves the iPad.

## Architecture

- **Stack (same as the ledger):** React + TypeScript + Vite; Dexie (IndexedDB); `vite-plugin-pwa`; hand-drawn SVG/CSS for the calendar (no UI or chart library); Vitest + Testing Library + `fake-indexeddb`; Playwright for the offline e2e.
- **No backend and no runtime network calls** apart from the app's own static files (ADR-0001). No analytics, no CDN fonts, no Google APIs.
- **Layers:**
  - `src/domain/`: pure, unit-tested logic. Local dates, Week keys, Streak, period summaries, Carry Over, search matching, Backup serialise/validate, reminder.
  - `src/db/`: Dexie schema, seeding, repositories.
  - `src/i18n/`: `th.ts`, `en.ts` dictionaries with identical keys, plus a `t()` hook. A test asserts the two key sets are equal.
  - `src/ui/`: screens.
- **Data model (schema v1):**
  - `Note { id: string (uuid), date: 'YYYY-MM-DD', text: string (non-empty after trim), starred: boolean, createdAt: number, updatedAt: number }`
  - `DayMood { date: 'YYYY-MM-DD' (primary key), mood: 1|2|3|4|5, updatedAt }`
  - `LifeArea { id, defaultKey?: 'work'|'health'|'relationships'|'money'|'learning', name?: string, emoji: string, hidden: boolean, order }`. The display name is `name` if set, else the i18n string for `defaultKey`.
  - `PlanItem { id, level: 'year'|'month'|'week', period: 'YYYY' | 'YYYY-MM' | 'YYYY-MM-DD' (Monday of the Week), text, areaId?: string, parentId?: string (only month → year), status: 'open'|'done'|'carried'|'dropped', carriedFromId?: string, order, createdAt, updatedAt }`. Year Goals, Month Goals and Week Tasks (GLOSSARY) are PlanItems at the three levels.
  - `Review { id: '<level>:<period>', level, period, best: string, missed: string, focus: string, updatedAt }`
  - `meta { id: 'meta', uiLanguage: 'th'|'en', firstUseAt, onboardingDone: boolean, lastBackupAt?, persisted: boolean, persistRequested: boolean }`
- **Navigation:** bottom tab bar with four tabs. Labels:

  | Tab | Thai | English |
  |-----|------|---------|
  | Today | วันนี้ | Today |
  | Week/Month | สัปดาห์ | Week |
  | Plan | แผน | Plan |
  | Settings | ตั้งค่า | Settings |

  The Week/Month tab has a segmented switch: สัปดาห์ / เดือน (Week / Month).
- **Dexie indexes** (schema v1; fixed in Task 1, later tasks do not change them):
  - `notes: 'id, date, starred, createdAt'`
  - `moods: 'date'`
  - `areas: 'id, order'`
  - `planItems: 'id, [level+period], parentId, carriedFromId, areaId'`
  - `reviews: 'id'`
  - `meta: 'id'`

  `PlanItem.order` is scoped per `level`+`period`. Note text is stored trimmed.
- **Routes** (hash routes; defined and tested in Task 1; later tasks only link to them):
  - `#/day/YYYY-MM-DD` is the **only** way to "open a Day". It opens the Today tab on that Day. A future, malformed or impossible date falls back to today.
  - `#/search`
  - `#/review/<level>/<period>`
  - `#/plan?week=YYYY-MM-DD`
- **Shared domain** (owned by Task 1): `src/domain/dates.ts` with tests. It contains:
  - `todayLocal`, `addDays`;
  - `weekOf` (the Monday), `isoWeek`;
  - month and year steppers;
  - language-parametrised formatters for the date, the Week label (range written "28 ธ.ค. 2026 – 3 ม.ค. 2027"; years are shown only when the range crosses a year) and the month label.

  Tasks 3–7 only consume these helpers.
- **File ownership** (keeps parallel tasks 3/4/7 and 5/6 conflict-free):
  - **Task 1** creates every file below and owns the shell:
    - `App.tsx`, the routing;
    - `TabBar.tsx` with a `badge` prop;
    - `SettingsScreen.tsx`, with all sections already imported;
    - `src/db/schema.ts`, `src/domain/dates.ts`.

    It also places **mount-point stubs** that later tasks fill:
    - in the Today stub: `<BackupReminder/>` (T7), a 🔍 header button linking to `#/search` (T6), and `<WeekTasksCard/>` (T4);
    - route components for search and the onboarding overlay (T6) and for review (T5);
    - the badge source `useReviewDue()` (T5).

    A task may edit a file owned by another task **only** to fill its own stub.
  - **Task 3:** `src/ui/today/`, `src/db/notes.ts`, `src/domain/streak*.ts`.
  - **Task 4:** `src/ui/plan/` (including `WeekTasksCard.tsx`), `src/db/plan.ts`, `src/db/areas.ts`, `src/ui/settings/AreasSection.tsx`.
  - **Task 5:** `src/ui/period/`, `src/ui/review/`, `src/db/reviews.ts`, `src/domain/{summary,carryOver,reviewDue}*.ts`.
  - **Task 6:** `src/ui/search/`, `src/ui/onboarding/`, `src/domain/{search,onboarding}*.ts`.
  - **Task 7a** (7b edits only `fileDelivery.ts`): `src/ui/settings/DataSection.tsx`, `src/ui/backup/` (including `BackupReminder.tsx` and `fileDelivery.ts`), `src/domain/{backup,reminder}*.ts`, `src/db/backup.ts`, and removing `ProbeSection.tsx` and its import.
- **i18n per task:** each task's keys go in its own files, `src/i18n/keys/tN.th.ts` and `tN.en.ts`. Task 1 creates them empty and spreads them into `th`/`en`, so parallel tasks never edit the same dictionary file. The Task 1 device probe is exempt from i18n, because Task 7a removes it.

## Global Constraints

- Base path is exactly `/daily-journal/`: Vite `base`, manifest `start_url` and `scope`, and service-worker scope. The IndexedDB database name is `daily-journal`, because the `pearyoxy.github.io` origin is shared with `monthly-ledger`. Data is never stored in Cache Storage.
- Manifest: `name` "บันทึก", `short_name` "บันทึก", `display: standalone`. Icon: a white notebook glyph centred on a solid indigo **#4338CA** square, no transparency, generated at 180/192/512 (+ maskable) from one SVG, as in the ledger. App theme/accent colour is #4338CA.
- UI language: Thai by default; English selectable in Settings → "ภาษา / Language". Every user-visible string comes from the i18n dictionaries. Dates use `th-TH-u-ca-gregory` or `en-GB` and always show Gregorian years (ค.ศ., e.g. "9 ธ.ค. 2026"), never พ.ศ.
- All dates are computed from local date parts, never `toISOString()`, as in the ledger. A Week starts on **Monday**. Week label: Thai "สัปดาห์ที่ {ISO week number} · {Mon–Sun range}", English "Week {n} · {range}".
- Mood scale, low to high, with labels:

  | Value | Emoji | Thai | English |
  |-------|-------|------|---------|
  | 1 | 😞 | แย่ | Bad |
  | 2 | 😕 | ไม่ค่อยดี | Meh |
  | 3 | 🙂 | เฉยๆ | Okay |
  | 4 | 😊 | ดี | Good |
  | 5 | 🤩 | ดีมาก | Great |

  Mood is optional. Tapping the selected Mood again clears it.
- Default Life Areas, seeded on first launch in this order: 💼 งาน/Work, 💪 สุขภาพ/Health, ❤️ ความสัมพันธ์/Relationships, 💰 การเงิน/Money, 📚 การเรียนรู้/Learning. The owner can add, rename, hide and reorder them. Hiding an Area that is in use keeps its labels on existing PlanItems; deleting is allowed only for unused Areas. An Area is "used" if any PlanItem of any status references it.
- **Referential integrity on delete** (so the owner's own Backup always restores): deleting a PlanItem, in the same transaction,
  - clears `parentId` on its child Month Goals;
  - clears `carriedFromId` on any item that points to it.
- **Notes:**
  - Notes can be added to today or any past Day, never a future Day. Any Note can be edited, deleted (with confirmation) or (un)starred.
  - Within a Day, Notes are listed oldest `createdAt` first.
  - A Note shows its `createdAt` time (HH:mm) only when written on its own `date`. Back-filled Notes show no time.
- **Note input:**
  - A standard `<textarea>` (no `contenteditable`, so Scribble works), placeholder "เกิดอะไรขึ้นบ้าง…" / "What happened?". It starts one line tall, grows with content, and has no length limit.
  - Saved with a "บันทึก" / "Save" button. The Enter key (with no Shift, and not while `isComposing`) also saves; JS cannot tell a hardware Enter from on-screen Return, so both save. Shift+Enter inserts a newline.
  - Save is disabled while the text is empty after trimming. This applies to both new Notes and edits; deleting a Note is done with Delete.
  - On the Today tab the input gets focus (`document.activeElement`) when the screen opens, except while onboarding is showing. iOS may decline to show the keyboard without a tap; that is acceptable.
  - "Today" is recomputed on `visibilitychange`/`focus`, as in the ledger's `useCurrentMonth.ts`. A Today tab left open on the previous today moves to the new today.
- **Streak:** the number of consecutive Days ending today (or yesterday, if today has no Note yet) that each have ≥ 1 Note, regardless of when the Note was written. Shown as "🔥 {n} วันติด" / "🔥 {n}-day streak". Hidden when 0.
- **Period summary** (shown in Week, Month and Year views and Reviews):
  - average Mood over Days that have a Mood (emoji of the value rounded half up, plus a one-decimal number), or "—";
  - Days written / days elapsed in the period. Days elapsed counts only Days up to today and on or after `firstUseAt`'s date, and is 0 for a future period.
  - Starred Note count;
  - plan items done / (open + done) at that level for that period. `carried` and `dropped` items are excluded from the denominator.
- **Review prompts** (identical at all three levels):
  1. ดีที่สุดของ{ช่วงนี้}คือ… / The best thing this {period} was…
  2. อะไรไม่เป็นไปตามแผน… / What didn't go to plan…
  3. {ช่วงหน้า}จะโฟกัส… / Next {period} I'll focus on…

  The placeholders are: สัปดาห์นี้/เดือนนี้/ปีนี้ and สัปดาห์หน้า/เดือนหน้า/ปีหน้า (EN: week/month/year).
- **Review saving and Carry Over:**
  - Review answers autosave on blur, when leaving the screen, and on `visibilitychange`/`pagehide`. All three may be empty.
  - Unfinished (`open`) items of that level and period are listed with two buttons: "ยกไป{ช่วงหน้า}" / "Carry over" and "ตัดทิ้ง" / "Drop".
  - Carry Over works at all three levels (Week Task → next Week, Month Goal → next month, Year Goal → next year). It sets the item's status to `carried` and creates a new `open` copy in the next period with `carriedFromId`, the same text, area and parent. A carried Month Goal keeps its `parentId` only if the next month is in the same year.
- **"Time to review" badge** on the Week/Month tab. A Review is **due** when it has no non-empty answer and its period is either:
  - (i) the current period, inside its window:
    - Week: Sunday;
    - Month: the last day of the month;
    - Year: 31 Dec;
  - (ii) the immediately previous period of that level, if that period ended on or after `firstUseAt`'s date.

  Older periods are never due. The badge shows when any Review is due. Opening the tab while a Review is due shows a "ถึงเวลาทบทวน" / "Time to review" banner that links to the oldest due Review. Any Review for any past or current period stays reachable from the Week and Month views.
- **Future periods:** the Week, Month and Plan views may navigate into future periods, so the owner can plan ahead. In the Week and Month views, future Day chips and calendar cells are shown greyed out and are not tappable.
- **Search:** case-insensitive substring match on Note text, with both sides NFC-normalised. Results are grouped by Day, newest Day first; tapping one opens `#/day/<date>`.
- **Onboarding:** shown on first launch while `onboardingDone` is false.
  - Target period: if the current month is December, next year and January; otherwise the current year and the current month.
  - Steps:
    - Step 1: language (ไทย / English).
    - Step 2: "ตั้งเป้าหมายปี {Y}" / "Set your goals for {Y}", up to 5 quick-add lines.
    - Step 3: "เป้าหมายเดือน{M}" / "Goals for {M}", up to 5 lines. Each line can optionally be linked to a Year Goal; the picker offers the Year Goals of that year, and is hidden when there are none.
  - Each step has "ถัดไป" / "Next" and "ข้าม" / "Skip". Skip moves to the next step without saving that step's lines; on Step 3 it finishes. Finishing sets `onboardingDone`.
- Plan sizes are guidance, not limits. The Plan screen shows a soft hint when a level exceeds the suggestion (Year ≤ 5, Month ≤ 5, Week ≤ 5): "แนะนำไม่เกิน 5 ข้อ" / "Tip: 5 or fewer".
- **Layout:**
  - Built for iPad in portrait and landscape and also usable on iPhone widths. Content column `max-width: 640px`, centred.
  - Respects safe-area insets. Tap targets ≥ 44 px. Input text ≥ 17 px (no iOS zoom; comfortable for Pencil).
- **Standalone use:** the app is used only as the installed Home Screen web app. Use a standalone banner and an update prompt (never auto-reload), as in the ledger (`src/ui/{StandaloneBanner,UpdatePrompt,standalone}`). Handle `persist()` as in the ledger's `src/db/meta.ts`: request it once ever (`persistRequested`) on standalone startup, and re-check `persisted` on every standalone startup.
  - Banner text: "เพิ่มแอปนี้ลงหน้าจอโฮมก่อนใช้งาน — ข้อมูลที่เขียนในแท็บ Safari จะไม่อยู่ในแอปที่ติดตั้ง" / "Add this app to your Home Screen first — notes written in a Safari tab are not kept in the installed app".
  - Update prompt: "มีเวอร์ชันใหม่ — แตะเพื่อโหลดใหม่" / "New version — tap to reload".
- Every screen works offline after the first load. Routing uses hash routes or none.
- **Backup** is in Settings → "ข้อมูล" / "Data".
  - JSON `{ app: "daily-journal", schemaVersion: 1, exportedAt, notes, moods, areas, planItems, reviews, meta }`, named `daily-journal-backup-YYYY-MM-DD.json`. It is handed over with the mechanism the Task 2 probe confirms; the default is the ledger's ADR-0003 Web Share pattern.
  - `meta` in a Backup contains only `uiLanguage`, `firstUseAt`, `onboardingDone`.
  - **Restore** replaces all data in one transaction, only after a confirmation that states the counts of Notes and PlanItems in the file. Invalid or foreign files are rejected with a message and leave data untouched.
  - On Restore, `uiLanguage`, `firstUseAt` and `onboardingDone` come from the file, and `lastBackupAt` is set to the file's `exportedAt`. `persisted` and `persistRequested` keep their values on the device.
  - All Backup/reminder date labels use the language-parametrised formatters. Unlike the ledger's `reminder.ts`, nothing is hard-coded in Thai.
  - The reminder banner appears on the Today tab when `lastBackupAt` (or `firstUseAt`) is more than 30 days ago and at least one Note exists.
- The GitHub token is requested from the owner via the secret card each time a push is needed, is used only for that command, and is never written to the repo, git config, or any persistent file.
- **Token check** (Tasks 2, 7c and 8b): these must find nothing.
  - `git log -p --all | grep -cE 'gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}'` = 0;
  - the same pattern with `grep -rE --exclude-dir=node_modules --exclude-dir=.git .`;
  - `git config --list`.

## Assurance and Budget

- Profile: standard
- Risk: medium. It is a personal app with no auth, payments or server. But data lives on one device, so Backup/Restore correctness is the main loss risk, and Task 7a is gated as high. Deploys are external side effects done inline with the owner present (Tasks 2, 7c and 8b). Scribble-in-standalone, Save-to-Drive, pick-from-Drive and the reminder automation are not covered by primary docs, so they are probed on the iPad in Task 2, before anything depends on them.
- Automatic fix rounds per task: 2
- Maximum subagent runs: 40. Worst case: 7 subagent tasks × (1 build + 2 fix rounds) = 21, plus about 13 reviews and re-reviews, plus a whole-branch review, a security review and spare. Tasks 2, 7b and 8b are inline.
- Milestones:
  - Tasks 1 and 2 (owner on iPad) by **2026-12-12**;
  - Tasks 3, 4 and 7a merged by **2026-12-19**;
  - Task 7b (owner-present deploy + Backup to Drive / Restore on the iPad) by **2026-12-20**;
  - Tasks 5 and 6 by **2026-12-24**;
  - Task 8b (owner on iPad) on **2026-12-28**, with a fallback slot on **2026-12-30**;
  - buffer to 2026-12-31.
- Concurrency: fill only live harness slots
- Usage checkpoints: before execute, after each frontier wave, before final gate

## Pre-execute setup (execute session, before Task 1)

`git init` in `~/Projects/daily-journal` and commit the existing docs as the initial commit, so tasks can run in worktrees.

## Tasks

### Task 1 — App shell, storage, i18n, PWA, device probe (tracer bullet)

1. **Scaffold** Vite + React + TS at the repo root, copying the ledger's toolchain, scripts and workflow, renamed to `daily-journal`.
2. **Storage:** Dexie DB with the v1 schema and indexes, and first-launch seeding of `meta` and the default Life Areas.
3. **i18n:** `th`/`en` dictionaries, per-task key files, the `t()` hook, and a language setting in Settings (Settings → "ภาษา / Language" switches immediately and persists).
4. **Shared dates:** `src/domain/dates.ts` per Architecture.
5. **Shell:**
   - four-tab bar with a `badge` prop;
   - hash routing with all routes from Architecture (`#/day/...` fully working);
   - stub screens and every mount-point stub;
   - layout rules (640 px column, safe-area insets, 44 px targets, 17 px inputs) as shared CSS.
6. **PWA:** manifest and icons per Global Constraints; standalone banner, `persist()` and update prompt as in the ledger.
7. **Device probe** (Settings section "ทดสอบเครื่อง", removed in Task 7a):
   - (a) a plain `<textarea>` labelled "ลองเขียนภาษาไทยด้วย Apple Pencil" for testing Scribble. Next to it, a second textarea that calls `focus()` on mount, to see whether iOS shows a caret or keyboard;
   - (b) share a sample `daily-journal-probe.json` via `navigator.share({files})`, showing the `canShare` result;
   - (c) `<input type="file">` without `accept`, which shows the picked file's name and size;
   - (d) the `persist()` result and standalone status.

Files: per the Architecture file layout, plus `public/icon.svg` and generated icons, `.github/workflows/deploy.yml`, `README.md` (dev section only), and tests.

- [ ] `npm test`, `npm run build`, `npm run e2e` pass. The e2e opens the app, goes offline, reloads and still renders the tab bar.
- [ ] Test: first launch seeds exactly the 5 default Areas and `meta` (`uiLanguage: 'th'`, `onboardingDone: false`); a second launch seeds nothing.
- [ ] Test: the `th` and `en` dictionaries have identical key sets.
- [ ] Test: switching language re-renders the tab labels.
- [ ] `dates.ts` unit tests:
  - `weekOf`/`isoWeek` across year boundaries: 2026-12-31 → week of 2026-12-28, ISO week 53; 2027-01-03 → same week; 2027-01-04 → ISO week 1;
  - Week-label range format in TH and EN, within one month, across months and across years;
  - month label in TH (ค.ศ., never พ.ศ.) and EN;
  - TZ runs under Asia/Bangkok and Europe/Lisbon.
- [ ] Route tests: `#/day/2026-12-01` opens that Day; a future date, `#/day/2026-02-30` and `#/day/abc` all fall back to today.
- [ ] The built manifest, precache and service worker use scope `/daily-journal/` (ledger-style `check:precache`/`check:urls` scripts pass).

### Task 2 — First deploy + iPad probe with the owner

**Deploy.** The owner creates an empty **public** repo `pearyoxy/daily-journal`. The session then:
1. requests a fine-grained token via the secret card (that repo only: Contents, Pages, Workflows, Actions read/write);
2. enables Pages with source "GitHub Actions";
3. pushes `main`;
4. confirms the deploy run succeeded, as in the ledger's Task 2.

**Probe.** The owner installs the app on the iPad (Safari → Share → Add to Home Screen) and, inside the installed app, checks:
- (a) Scribble writes Thai into the probe textarea (add the Thai keyboard first if needed);
- (b) the share sheet's "Save to Files" can choose **Google Drive** (if it isn't listed: Files → Browse → ⋯ → Edit → enable Google Drive, after installing the Google Drive app);
- (c) the file picker can open the saved probe file from Google Drive;
- (d) the reminder automation works: a Shortcuts personal automation "Time of Day 21:00" either opens the installed app or shows a notification;
- (e) whether the auto-focused probe textarea shows a caret or keyboard.

The session records the results under "Device probe results" in this plan. It then rewrites:
- the `fileDelivery.ts` mechanism sentence in Task 7b;
- the reminder instructions in Task 8a.

If (b) or (c) fails, stop and bring the alternatives (e.g. iCloud Drive) back to the owner before Task 7b. If (a) fails, tell the owner; the app still works with the keyboard.

- [ ] `https://pearyoxy.github.io/daily-journal/` loads over HTTPS. Installed app opens standalone and still opens in airplane mode.
- [ ] Probe results (a)–(e) recorded in this plan.
- [ ] Token check per Global Constraints finds nothing.

### Task 3 — Today: Notes, Star, Mood, Streak, day navigation

**Domain:** Streak (uses `dates.ts`).

**Today tab (mockup ①):**
- **Header:** the Day's date; ‹ and › to step Days (› disabled on today); tapping the date opens a native date picker (max = today), with the chosen date always also shown in our own ค.ศ. format. Streak chip.
- **Mood row:** 5 emoji buttons.
- **Note input**, per Global Constraints.
- **Note list:** time (when applicable), text, and a ☆/★ toggle. Tapping the text opens inline edit with Save / Delete (Delete has a confirmation).
- `<WeekTasksCard week={weekOf(day)} />` (stub from Task 1; Task 4 fills it).
- An empty Day shows "ยังไม่มีบันทึกวันนี้ — เขียนสั้นๆ ก็พอ" / "Nothing yet today — a line is enough" (for past Days: "ไม่มีบันทึกในวันนี้" / "No notes on this day").

- [ ] Streak unit tests: none; today only; yesterday-only streak; a gap breaks it; back-filled Notes count; TZ tests under Asia/Bangkok and Europe/Lisbon as in the ledger.
- [ ] Component tests:
  - add a Note with the button and with Enter; Shift+Enter inserts a newline; Enter while `isComposing` does not save;
  - an empty or whitespace Note is not saved; Save is disabled when an edit is emptied;
  - edit; delete with confirm; star toggle;
  - Mood set, change and clear;
  - a future Day is not reachable; a back-filled Note shows no time;
  - the textarea is focused on open and is a real `<textarea>` element;
  - "today" rolls over on `visibilitychange` (mocked clock).

### Task 4 — Plan: Year Goals, Month Goals, Week Tasks, Life Areas

**Plan tab (mockup ③).** Three sections, each with ‹ › period navigation, defaulting to the current year, month and Week:
- 🎯 ปี {Y} / Year {Y};
- 📅 {month name} — each Month Goal can pick a parent Year Goal from that year;
- 🗓 the Week label.

**Items:** quick-add input per section; each item shows a checkbox (open ⇄ done), its text, an optional Area chip and, for Month Goals, "↳ {parent}".
- Tapping an item edits its text, Area and parent, and offers Drop (status `dropped`, shown struck through and greyed) or Delete (with confirmation; referential-integrity rule per Global Constraints). Empty text cannot be saved.
- Reordering uses up/down buttons in edit mode (no drag).
- Soft size hint per Global Constraints.

**Other pieces:**
- `WeekTasksCard`: the given Week's Tasks with checkboxes and a "done/total" count. When empty, a link "วางแผนสัปดาห์นี้" / "Plan this week" goes to `#/plan?week=<that Week's Monday>`.
- Settings `AreasSection`: add, rename, hide/unhide, reorder, delete-if-unused.

- [ ] Component tests:
  - add, edit, tick, drop and delete at each level;
  - Month Goal parent link;
  - a hidden Area is still shown on existing items but not offered for new ones;
  - WeekTasksCard reflects ticks made on the Plan tab;
  - the soft hint appears at 6 items;
  - `#/plan?week=` opens that Week.
- [ ] Integrity tests: deleting a Year Goal with child Month Goals clears their `parentId`; deleting an item that has a carried copy clears the copy's `carriedFromId`; an Area referenced only by a `dropped` item cannot be deleted.

### Task 5 — Week/Month views and Reviews (Week, Month, Year) with Carry Over

**Week view (mockup ②):**
- Week label with ‹ ›;
- a row of 7 Day chips (weekday letter + Mood emoji or "·"), each tappable to open that Day on Today;
- "★ เหตุการณ์ที่มาร์กไว้" / "★ Starred" — Starred Notes in the Week as "{weekday} · text";
- the Week Tasks card;
- period summary;
- "ทบทวนสัปดาห์" / "Review week" button.

**Month view:**
- month label with ‹ ›;
- a calendar grid, Monday-first: each Day is tinted by Mood (5 tints of the accent; none if no Mood) with a dot when it has Notes; tapping a Day opens it on Today;
- Starred Notes of the month;
- Month Goals with status;
- period summary;
- "ทบทวนเดือน" / "Review month".

The Year Review is reached from a link "ทบทวนปี {Y}" / "Review {Y}" at the bottom of the Month view, shown in every month, and from the due-Review banner.

All Day taps link to `#/day/<date>`. The views navigate into the future per Global Constraints.

**Review screen (mockup ④), at `#/review/<level>/<period>`, one component for all levels:**
- the period summary;
- for Year: every Year Goal with its status, plus each one's count of done child Month Goals;
- the three prompts;
- the unfinished items list with Carry Over / Drop.

**Badge and banner:** implement `useReviewDue()` (the Task 1 stub) per the "Time to review" rule, and the banner on the Week/Month tab.

- [ ] Unit tests for the period summary:
  - average Mood rounding (including x.5);
  - "—" when there are no Moods;
  - days elapsed for current, past and future periods and the `firstUseAt` cut-off;
  - carried and dropped items excluded.
- [ ] Unit tests for Carry Over at each level, including the Month-Goal parent rule across a year boundary (Dec → Jan drops the parent), Week → next Week across a year boundary, and Year → next year.
- [ ] Unit tests for the "due" rule:
  - each level inside and outside its window;
  - the previous period due, and older periods not due;
  - a period before `firstUseAt` not due;
  - a Review with only empty answers still due;
  - the oldest due Review chosen.
- [ ] Component tests:
  - the Review autosaves (including on `visibilitychange`) and reloads;
  - Carry Over creates exactly one open copy in the next period and marks the original `carried`;
  - Day chips show Mood emojis; Starred Notes, Week Tasks and the summary render; calendar cells are tinted by Mood and dotted when Notes exist; future cells are not tappable;
  - tapping a Day chip or calendar Day goes to `#/day/<date>`;
  - the tab badge renders when a Review is due.

### Task 6 — Search and Onboarding

- **Search:** a 🔍 button in the Today header opens Search. It has a text field and results per Global Constraints, each result showing the date and text with the match highlighted. Empty query shows nothing; no results shows "ไม่พบบันทึก" / "No notes found".
- **Onboarding:** per Global Constraints (three steps, "ข้าม" / "Skip" on each). Its Year Goals and Month Goals become PlanItems; Month Goals are linked to a Year Goal through an optional picker.

- [ ] Unit tests: search matching for Thai text, for NFC vs decomposed forms (e.g. ำ vs ํา), for mixed-case English, and for no match.
- [ ] Unit test: onboarding target computation for a December date and for a non-December date.
- [ ] Component tests:
  - Skip advances, and Skip on Step 3 finishes and sets `onboardingDone`;
  - completed onboarding creates the expected PlanItems with parents;
  - the parent picker is hidden when Step 2 was skipped;
  - onboarding never shows again after done;
  - a search result links to `#/day/<date>`.

### Task 7a — Backup, Restore, reminder; remove probe

Implement Backup/Restore and the 30-day reminder per Global Constraints. Mirror the ledger's:
- `src/domain/backup.ts` and `src/domain/reminder.ts`;
- `src/db/backup.ts` (atomic Restore);
- `DataSection` and the `src/ui/backup/` UI.

Only the hand-over of the file is isolated in `src/ui/backup/fileDelivery.ts`. Implement it with the ledger's ADR-0003 pattern for now: Web Share with an `application/json` File and no title/text, a `text/plain` fallback, then an `<a download>` fallback with the "saved?" confirmation. Restore uses `<input type="file">` without `accept`.
- Settings → "ข้อมูล" shows "สำรองล่าสุด: {date}" / "Last backup: {date}" or "ยังไม่เคยสำรอง" / "Never backed up".
- `BackupReminder` (the Today mount point) shows the reminder banner, with a button that runs Backup.
- Remove `ProbeSection` and its import.

**Backup validation** (all must pass):
- `app === "daily-journal"` and `schemaVersion === 1`;
- field types per the data model (string, boolean, number, enums);
- unique ids per table and unique `DayMood.date`;
- dates are real `YYYY-MM-DD` dates and Moods are integers 1–5;
- `level`/`period` formats agree (a week `period` is a Monday);
- `parentId` appears only on month items and points to a year item of the same year;
- every `areaId`, `parentId` and `carriedFromId` refers to an existing record;
- Review `id === level + ':' + period`;
- statuses are in the enum, and Note and PlanItem text is non-empty after trim;
- `meta` has only the three Backup fields, with the right types.

- [ ] Round-trip test: seed data → Backup → wipe → Restore → every table deep-equals the original (including ids); meta follows Global Constraints.
- [ ] Round-trip test seeded **after** deleting a parent Year Goal and a carried item, using the Task 4 delete functions. The Backup validates and restores.
- [ ] Each invalid case above, plus invalid JSON, is rejected with existing data unchanged (one test each).
- [ ] Restore is atomic: a failure midway leaves old data intact (test).
- [ ] Reminder logic tested at 29/30/31 days, with and without a prior Backup, and with zero Notes.
- [ ] "Last backup" label renders in TH and EN (test).
- [ ] `ProbeSection` is gone: `grep -r ProbeSection src` finds nothing.

### Task 7b — Finalise file delivery from the probe

Rewrite `src/ui/backup/fileDelivery.ts` (and its tests) to the mechanism the Task 2 probe confirmed: **Web Share with one `application/json` File and no title/text is the primary path (owner saves via Save to Files → Google Drive); a share rejected with `AbortError` is a user cancel — no fallback, no `lastBackupAt`, no error message; other share failures / no `canShare` fall back to the `text/plain` File, then `<a download>` with the "saved?" confirmation.** No other file changes.

- [ ] Tests for the confirmed path and its fallbacks pass.
- [ ] `npm test` and `npm run build` pass.

### Task 7c — Mid-way deploy + Backup to Drive on the iPad (owner present)

Push `main` (token rules) and verify the deploy. With the owner, on the installed iPad app:
1. write two Notes and a Week Task;
2. Backup → Save to Files → Google Drive;
3. delete one Note;
4. Restore the file from Google Drive.

Both Notes must be back.

- [ ] Backup → Drive → Restore round-trip works on the iPad; result recorded under "Device probe results".
- [ ] Token check per Global Constraints finds nothing.

### Task 8a — README and network check

**README.md (Thai)** covers:
- install on iPad (Safari → Add to Home Screen; always open from the icon; do not install on iPhone, per ADR-0001);
- enable the Thai keyboard for Scribble;
- add Google Drive to Files;
- back up and restore with Google Drive (step by step, like the ledger README);
- set the 21:00 reminder with a Shortcuts personal automation (Time of Day 21:00, Daily, Run Immediately): first try the **Open App** action with "บันทึก"; if the app is not listed, use **Show Notification** "เขียนบันทึกวันนี้" (probe step not yet done — the owner confirms which works in Task 8b, and the README is corrected then);
- the developer section.

**Network check:** a Playwright e2e that logs every request and clicks through every tab, Search, a Review and Settings. It must see zero requests outside `/daily-journal/`.

**Copy list:** a file `docs/plans/reports/daily-journal-pwa/copy-review.md` listing every TH/EN string pair, so the owner can review the copy in 8b.

- [ ] README sections above present, in Thai, with steps matching probe results.
- [ ] Network-check e2e passes. `npm test`, `npm run build` and `npm run e2e` pass.

### Task 8b — Final deploy and on-iPad acceptance (owner present)

1. Push `main` (token rules) and verify the deploy.
2. With the owner, on the installed iPad app, walk through every Acceptance Criterion and record pass or fail in this plan.
3. The owner skims the copy list; any wording changes go to a small `mew-worker` fix round, then another deploy.
4. Before 2027-01-01, clean up the test data per the owner's decision: **<still open at approval (2026-12-09): ask the owner in Task 8b, recommended = remove and reinstall the app to start clean; alternative = keep the data>**.

- [ ] Every Acceptance Criterion marked pass.
- [ ] Token check per Global Constraints finds nothing.

## Execution Directive

| # | Task | Agent | Mode | Blocked by | Review gates |
|---|------|-------|------|-----------|--------------|
| 1 | App shell, storage, i18n, PWA, probe | mew-worker | subagent | — | build+test, code review |
| 2 | First deploy + iPad probe (owner present) | (session model) | inline | 1 | deploy verified, owner confirms probe on iPad, token check |
| 3 | Today: Notes, Star, Mood, Streak | mew-worker | subagent | 1 | build+test, code review |
| 4 | Plan + Life Areas + WeekTasksCard | mew-worker | subagent | 1 | build+test, code review |
| 7a | Backup/Restore/reminder, remove probe | mew-worker-heavy | subagent | 1, 4 | build+test, code review, security review (file-input boundary) |
| 7b | Finalise fileDelivery from probe | mew-worker | subagent | 2, 7a | build+test, code review |
| 7c | Mid-way deploy + Drive round-trip on iPad (owner present) | (session model) | inline | 7b | deploy verified, owner confirms round-trip, token check |
| 5 | Week/Month views + Reviews + Carry Over | mew-worker | subagent | 3, 4 | build+test, code review |
| 6 | Search + Onboarding | mew-worker | subagent | 3, 4 | build+test, code review |
| 8a | README + network-check e2e + copy list | mew-worker | subagent | 5, 6, 7c | build+test, whole-branch review |
| 8b | Final deploy + on-iPad acceptance (owner present) | (session model) | inline | 8a | deploy verified, owner acceptance on iPad, token check |

## Acceptance Criteria

- [ ] The installed app on the owner's iPad opens offline and shows the Today tab, with the Note input focused (`document.activeElement`; whether the keyboard pops up depends on iOS, see probe (e)).
- [ ] The owner can write a Note by Apple Pencil Scribble in Thai (or the probe result explains why not, and keyboard input works).
- [ ] Notes: add, edit, delete, star; back-fill a past Day; no future Days; Mood set, change and clear; Streak correct.
- [ ] Plan: Year Goals, Month Goals (linked to a Year Goal) and Week Tasks can be added, ticked, dropped and labelled with a Life Area. Today shows this Week's Tasks.
- [ ] Week view shows the Day chips with Moods, the Week's Starred Notes, Week Tasks and the summary. Month view shows the Mood calendar, Starred Notes, Month Goals and the summary.
- [ ] Week, Month and Year Reviews save the three answers. Carry Over moves unfinished items to the next period. The "time to review" badge appears in its window.
- [ ] Search finds Notes by text (Thai and English).
- [ ] Onboarding (in December) offers to set 2027 Year Goals and January Month Goals, and can be skipped.
- [ ] The UI switches fully between Thai and English (no Thai left in English mode, checked against the copy list), and years are always ค.ศ.
- [ ] Backup saves a file to **Google Drive** via Files. Restore from that file on the iPad brings everything back. The reminder banner appears after 30 days without a Backup.
- [ ] Zero network requests outside the app's own files. No secrets in the repo.
- [ ] Live at `https://pearyoxy.github.io/daily-journal/` by **2026-12-31**.

## Out of scope

- iPhone + iPad sync / direct Google Drive API sync: too costly and fragile for v1 (ADR-0001); this is the v2 candidate.
- AI summaries or sending Notes to Claude: conflicts with on-device privacy. A "copy this month's Notes" export is a possible later add-on.
- Handwriting stored as ink drawings: Scribble converts handwriting to text, which keeps search and summaries working (research §2).
- Push notifications from the app: these need a server; the reminder uses iOS Shortcuts instead.
- Photos/attachments on Notes, tags beyond Star, multiple journals or users.
- Changes to the `monthly-ledger` app.

## Device probe results

Recorded 2026-12-10 on the owner's iPad, installed Home Screen app (standalone: true), deploy of main `0176573`.

- (a) Scribble: the owner wrote "วางแผน" with Apple Pencil into the plain `<textarea>`: **pass**.
- (b) Web Share `navigator.share({files:[application/json File]})` with no title/text: `canShare: true`, "แชร์สำเร็จ". Share sheet → Save to Files → **Google Drive** saved `daily-journal-probe.json`, 68 bytes (correct JSON). An earlier attempt (13:07) produced a 73-byte file containing only the button label — owner mis-tap, not the app.
- (c) `<input type="file">` without `accept` → Browse → Google Drive → `daily-journal-probe.json — 68 ไบต์`: **pass**.
- (d) `persist()`: requested=true, persisted=true; standalone=true: **pass**.
- (e) auto-focus: `focus()` succeeded; the owner reports the auto-focused field behaves OK on opening: **pass** (keyboard pop-up remains up to iOS, per Acceptance Criteria).
- Reminder automation (Shortcuts, Time of Day): **not yet set up** — the owner skipped it on 2026-12-10. Re-tried with the owner in Task 8b; README (8a) documents both options.
- Airplane mode: the installed app opens offline from the icon: **pass**.
- Task 7c (2026-12-10, deploy `5604081`): on the installed iPad app the owner wrote two Notes and a Week Task, made a Backup → Save to Files → Google Drive, deleted one Note, restored `daily-journal-backup-2026-12-10.json` from Google Drive — both Notes and the Week Task were back: **pass**.
- Conclusion: Backup hand-over = Web Share of an `application/json` File with no title/text → Save to Files → Google Drive works; Restore via `<input type="file">` (no `accept`) from Google Drive works. A dismissed share sheet rejects with `AbortError`.

## Status
interviewed 2026-12-09 | approved: 2026-12-09 | executed: in progress (1,3,4,5,6 merged; 7a reviewed, merge held; 2 deployed, iPad probe pending) | delivered: -
