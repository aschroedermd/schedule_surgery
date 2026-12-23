# Resident OR Coverage Planner

A no-PHI shared planner for weekly resident/fellow coverage of attending OR blocks and clinic sessions.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Install the local Call Builder solver (Python 3.11+):
   ```bash
   python3 -m venv .local/call-builder-venv
   .local/call-builder-venv/bin/pip install -r requirements-call-builder.txt
   ```
3. Start Postgres:
   ```bash
   npm run db:up
   ```
4. Copy `.env.example` to `.env` and set local passwords/API keys:
   ```bash
   cp .env.example .env
   ```
5. Start the app:
   ```bash
   npm run dev
   ```

Open http://localhost:5173.

If Docker Desktop is not running and you only need a temporary preview, start without persistence:

```bash
DATABASE_URL=memory npm run dev
```

## What Is Implemented

- The Assistant tab has a **Clear chat** button that removes the signed-in account's saved messages and starts the next question with fresh context. It is available to every account type once history loads and the current response finishes. Clearing also updates other open tabs and survives signing out or restarting the server; it does not reset daily usage limits.
- Username/password browser logins. Seeded account-eligible residents use first-initial-plus-last-name usernames such as `aadeleke`; login also accepts one accidental alphabetic middle initial immediately after the first initial when no exact username exists. Off-service rotators from outside programs remain assignable-only unless `accountEligible` is enabled. Set `SEED_USER_PASSWORD` privately if those accounts should be login-ready.
- The signed-in landing page is a schedule assistant powered by the OpenAI Responses API by default. It uses `gpt-5.6-luna`, with `gpt-5.6-terra` as its automatic fallback. Admins can change the text provider and model ids for all users in the chatbot settings panel or through `/api/admin/chat-settings`; OpenRouter remains available as an alternate text provider. The assistant can read OR/clinic, call, calendar, and vacation context through permission-aware tools. Each user has 20 requests per Eastern-time day and receives a warning at five remaining.
- Admin browser sessions have a private **User interactions** tab under the admin menu. It lists users with a visible, active Assistant tab and allows joining between responses. Admin-agent replies use the same assistant presentation, randomized waiting messages, streamed text, and voice controls as API replies; there are no responder labels, join status messages, or takeover popups. Selecting another conversation, leaving the dashboard, or losing the admin heartbeat returns pending questions to AI without a resend.
- Conversation transcripts and support audit events persist per account in `CHAT_CONVERSATIONS_PATH` (default: a `conversations` directory beside `USER_STORE_PATH`, so the production `/data` volume also holds chat history). Visible users refresh every three seconds; presence expires after 25 seconds and support ownership after 30 seconds without a heartbeat. Replies and ownership are guarded against competing tabs, duplicate sends, and late responses. Live presence and leases clear on server restart while transcripts survive. This store, like the file user store, requires a single app process; multiple replicas would require shared storage and distributed leases. Existing API-only chat requests keep their current behavior.
- The assistant has a server-persisted, API-editable residency wiki with linked articles for program rules, services, hospitals, attendings, workflows, and reviewed clinical references. It injects a small relevant wiki context when possible and can search/read linked pages when more detail is needed. Structured clarification and confirmation questions render as response buttons in chat.
- A private, nested Git wiki workspace can pull the server knowledge base, ingest PDF/DOCX/text sources into agent-generated drafts, preserve source hashes and review metadata, validate links and publication requirements, and transactionally sync approved changes back through the admin API.
- Hold-to-record voice messages are transcribed server-side with `nvidia/parakeet-tdt-0.6b-v3`; set `OPENROUTER_API_KEY` privately before starting the app.
- The assistant's muted speaker control enables concise spoken-response mode with five ElevenLabs voice buttons. The default IDs are `kSvMZug5ZFM9sKGpLAei` (James), `dWAnId3mzfl4fTszwtOG`, `0rEo3eAjssGDUCXHYENf`, `onwK4e9ZLuTAKqWW03F9`, and `ia2hmHnWgMXcUgmY4yVU`. Each user's last selected voice is saved across sign-ins. Set `ELEVENLABS_API_KEY` privately, and use the admin APIs to change provider settings or each user's daily quota. Every user starts with 12 spoken responses per Eastern-time day. See the [ElevenLabs TTS API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).
- No `guest` account is seeded. `admin` starts with the private `ADMIN_PASSWORD` configured when the user store is first created.
- Accounts have one of five types: resident, attending, student, APP, or admin. APP accounts have view-only service privileges and are excluded from resident matching and Call Builder. In Users, select APP and link an individual coverage profile. A profile belongs to at most one account. Unlinked accounts can browse without publishing. Admins get a Users tab for single or bulk account creation, deletion, temporary-password resets, attending identity links, and per-service `view`, `request`, or `edit` privileges. New non-admin accounts default to view-only access.
- New accounts can use view/request/edit presets, custom service privileges, or copied privileges from an existing user. If neither `password` nor `temporaryPassword` is supplied, the temporary password is `schroeder1`; it is shown once and opens the password-change screen on every login until the user chooses a new password. Users can select `Skip for now` to continue in the current session; a fresh login shows the screen again.
- Residents may save one priority and one secondary call-off request per rotation block from the Call tab. Replacing a block's priority request requires confirmation and resets its submission timestamp. Call Builder favors priority before secondary requests, then PGY-4/5 before PGY-2/3 before PGY-1, and finally earlier submissions within each seniority group.
- Passwords are stored as `scrypt` hashes in `USER_STORE_PATH` instead of plaintext, so current passwords are not viewable; admin resets and generated new-user passwords are temporary and shown once.
- Weekly Monday-Friday board with OR blocks, turnover-aware sequential case timing, clinic sessions, warnings, and activity feed.
- The monthly calendar defaults to **Main residency calendar**, with structured API conferences (times, locations, Teams links, and weekly/monthly recurrence), submitted/API event notes, Friday morbidity & mortality conference, shared call summaries, and compact stacked vacation rows for all general surgery residents. **Service rounding calendar** shows the selected service’s daily roster, weekend rounders (including on-service call residents), unassigned coverage, days off, unavailable time, and vacations.
- **Users → Service groups & APPs** lets admins add a profile service-wide or create a group and add profiles within it. Enter a schedule name and optional full name, phone and email. Contact details are visible to signed-in students and staff. Choose the APP role and the profile under **Own coverage profile** to grant self-service scheduling. Renaming or moving a profile preserves the login link and moves all past and future shifts with it.
- Vasc (Keely) residents cover both vascular groups. Each group manages its own APP and attending schedules. CCVS APP shifts appear in Vasc service weeks, the Vascular rounding calendar, and relevant personal schedules. Search Contacts for Vasc, Keely, CCVS, Jefferson, JSC, or a team member. All signed-in users including students can call, email, and save the CCVS NP contact. The Block 7 email is the baseline. Linked APPs can publish their own weekly changes in My Schedule, including future dates, hours and days off. Blank dates remain distinct from days off. Missing dates are unknown and never create resident or attending call assignments.
- Dedicated attending coverage on the Call tab for EGS, Trauma, SCC, consolidated ACS night call, day/night backup, Practice/Elective, Vascular, Pediatrics, and NRV/New River Valley. The four independent lines support separate day/night assignments on every date, automatic night-to-day fallback, and weekend-day carryover for missing Friday-Sunday entries. Backward-compatible weekend shorthand runs through Monday 6 AM, starting Friday morning for NRV and Friday 5 PM for the other lines. Call-day cards expand to the full team and the main calendar shows compact PR/V/PEDS/NRV coverage. A designated minimally invasive fellow may cover Practice weekend call while remaining outside the resident call pool.
- Every signed-in resident can submit one priority and one secondary Friday, Saturday, Sunday, or full-weekend call-off request per block from the Call tab, with an optional no-PHI reason. Requests are persisted, visible to Call Builder users, and may be withdrawn by their owner.
- A dedicated per-user **Advanced editor** setting is available to residents and attendings. All signed-in accounts can browse resident blocks in the Blocks tab. Advanced editor unlocks the block-aware Call Builder and editing in Blocks for resident rotation blocks, vacation ranges, and other dated time off with a free-text scheduling note. These edits update the shared database directly. Admins can grant or revoke the setting from the Users tab.
- QGenda published-schedule synchronization on every server startup and daily around 03:00 Eastern, with an admin **Sync now** action, persisted success/failure status, transactional ACS-night validation, and manual/API coverage endpoints.
- Request-privileged calendar edits are submitted as requests; users with edit privilege for that service can approve or deny them from the Requests tab.
- Manual setup for hospitals, attendings, residents/fellows, off-service rotators, resident block rotations, unavailable time, case defaults, OR blocks, cases, and clinic sessions.
- Auto-suggestion that preserves non-suggestion assignments and prioritizes safe OR coverage before clinic assignment; assignable-only off-service rotators stay out of suggestions unless they are account-eligible.
- Warning-but-allow behavior for roster/calendar off days, post-call assignments, overlapping coverage, cross-hospital split risk under the 90-minute buffer, and same-day arrangement checks when a resident has a stronger interest-matched case available.
- Optimistic concurrency with state versions, 409 conflict responses, and browser auto-refresh over Server-Sent Events.
- Personal "Mine" view, per-resident one-character markers, per-resident ICS export, and browser print support.
- Copyable uncovered day/week messages.
- Postgres-backed shared state using `DATABASE_URL`.
- Case preferences: admin-controlled view/edit access to a searchable surgeon/procedure library, ordered instrument alternatives, and case-specific contingency changes with a live editing preview. See [docs/CASE_PREFERENCES.md](docs/CASE_PREFERENCES.md).
- Browser user credentials are stored separately from planner state using `USER_STORE_PATH` (local default `.local/users.json`, production default `/data/users.json` through a Docker volume).

## Verification

```bash
npm run lint
npm test
npm run build
npm audit
```

## Privacy Boundary

The app is designed for no-PHI scheduling metadata only. Do not enter patient names, MRNs, DOBs, or patient identifiers into procedure labels or notes.

## Wiki Authoring

```bash
npm run wiki -- init --workspace ../residency-knowledge --server https://your-domain.example --remote YOUR_PRIVATE_GIT_URL
npm run wiki -- pull --workspace ../residency-knowledge
npm run wiki -- ingest ./path/to/reviewed-source.docx --workspace ../residency-knowledge --source-type direct-review --author "Reviewer name"
npm run wiki -- validate --workspace ../residency-knowledge
npm run wiki -- diff --workspace ../residency-knowledge
npm run wiki -- deploy --workspace ../residency-knowledge --dry-run
```

The separate private Git workspace opens directly as an Obsidian vault and is the canonical knowledge source. `wiki deploy` publishes its validated state to the web app; the server retains a searchable runtime copy for the assistant. Agent-generated material remains draft until explicitly reviewed and published. See [docs/WIKI_INGESTION.md](docs/WIKI_INGESTION.md) for the complete ingestion, provenance, review, deployment, and private-backup workflow.

## Deployment And API

- [Publish the scheduling app directly to DigitalOcean](docs/DIRECT_PUBLISH.md)
- [Tester integration and setup](docs/TESTER_DEPLOYMENT.md)
- DigitalOcean deployment guide: [docs/DEPLOY_DIGITALOCEAN.md](docs/DEPLOY_DIGITALOCEAN.md)
- API/MCP guide: [docs/API.md](docs/API.md)
- Agent API and remote rebuild guide: [docs/AGENT_API_GUIDE.md](docs/AGENT_API_GUIDE.md#rebuild-and-deploy-the-production-server)
- Private wiki ingestion and synchronization: [docs/WIKI_INGESTION.md](docs/WIKI_INGESTION.md)
- OpenAPI is served at `/api/openapi.json` when the app is running.
- AI agents can read the public landing page at `/agent` or fetch its JSON quick guide at `/api` or `/api/agent-guide` before authenticating.
- Configure the QGenda poller with `QGENDA_SYNC_ENABLED`, `QGENDA_PUBLIC_LINK_URL`, and the optional sync-window/time-zone variables documented in [docs/API.md](docs/API.md#attending-coverage-and-qgenda).

### SalzTrack

SalzTrack is a spoof tracker available from Account. Admins always have access; other users need the **SalzTrack access** checkbox enabled and saved in Users. Sign in again or reload after a permission change. The on-screen keypad accepts `3320` (Roanoke Memorial main hospital), `3321` (east side of the hospital campus), and `3323` (Riverside 3). Leaflet displays a pannable OpenStreetMap map with a face beacon and a return-to-Salzberg button. There is no text input or phone keyboard.

`9111` opens Salz Control: drag his face, tap **Drop a position** and tap the map, or hold the D-pad to move him progressively. Each change saves the shared position. `1234` opens the live viewer, refreshing about every 400 ms while connected. Panning pauses following; **Return to Salzberg** resumes it. These are manually controlled joke positions, with no device location collection. Every read and edit checks the account's current SalzTrack permission; editing additionally requires a server-issued grant from the `9111` screen. Grants expire or close when leaving the editor.

The shared position persists in `salztrack.json` beside `USER_STORE_PATH` (so the production `/data` volume retains it across restarts). Override with `SALZTRACK_STORE_PATH` if needed. Like the file-based user store, this assumes one app process owns the file. No map API key is needed; visible OpenStreetMap attribution and normal browser tile caching are retained. Internet access to `tile.openstreetmap.org` is required for map tiles.
