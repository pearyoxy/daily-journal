# Journal data lives only on the owner's iPad; Backup files go to Google Drive through the Files app

The journal is written on one device, the owner's iPad, so they can use Apple Pencil (Scribble converts Thai handwriting into text in standard text fields — research `docs/research/2026-12-09-ipad-pencil-and-google-drive.md` §1). The data sits only in that installed Home Screen web app's browser storage. There is no server, no account, and no sync. iPhone and iPad cannot share this storage (research §5). We rejected direct Google Drive sync (Drive API via Google Identity Services). It works without a backend, but it needs a re-auth tap about every hour and gets no refresh tokens. Its sign-in popup in a Home Screen app is unverified, and Testing-mode grants lapse after 7 days (research §4). That cost did not fit a v1 due on 2026-12-31. Backup reuses the sibling Monthly Ledger's Web Share → "Save to Files" pattern (its ADR-0003). The owner picks the Google Drive location in Files, so the app never talks to Google.

## Consequences

- The app makes no network requests at runtime except to load its own files. Notes stay private on the iPad.
- Writing on the iPhone gives a separate, unconnected journal, so the owner is told to install it only on the iPad.
- A lost iPad means data loss back to the last Backup, which is why the 30-day Backup reminder exists.
- Adding iPhone + iPad sync later means adding Drive API auth (or a server) and merge rules. That is a v2 project, not a tweak.
