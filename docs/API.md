# Resident OR Coverage Planner API

The app exposes a JSON API for browser users, scripts, and future MCP servers.

## Authentication

Every account can create a personal API key on the **Account** tab. The key is shown once. Send it as `X-API-Key`; the server checks that account's current privileges on each request. Rotating or revoking a key takes effect immediately. Changing or resetting the account password also revokes it. API key creation requires a completed password change and a browser session.

```bash
curl -H "X-API-Key: $MY_API_KEY" https://your-domain.example/api/session
```

The same endpoints are available to scripts: `GET /api/me/api-key` shows whether your account has a key, `POST /api/me/api-key` creates or rotates it, and `DELETE /api/me/api-key` revokes it. Use a browser session bearer token for these three operations. An API key cannot create or revoke itself.

All accounts can read their visible schedule and use `POST /api/chat` to ask about OR blocks, call assignments or totals, and directory phone numbers. The normal per-account daily chat limit applies. Service editors can create cases with `POST /api/entities/cases` and assign people to cases or blocks with `POST /api/assignments` for services they can edit. Linked attending accounts can create their own cases, while assigning residents requires service edit privilege.

```bash
curl -X POST https://your-domain.example/api/chat \
  -H "X-API-Key: $MY_API_KEY" \
  -H "content-type: application/json" \
  -d '{"serviceLine":"Davies","messages":[{"role":"user","content":"What OR blocks are on Monday, and who is on call?"}]}'
```

For writes, first fetch `GET /api/state` to resolve the current block, resident, and service ids. Send its `version` in `X-State-Version`:

```bash
curl -X POST https://your-domain.example/api/entities/cases \
  -H "X-API-Key: $MY_API_KEY" \
  -H "X-State-Version: $STATE_VERSION" \
  -H "content-type: application/json" \
  -d '{"id":"case_example_1","blockId":"block_chen_mon","procedureLabel":"Laparoscopic cholecystectomy","durationMinutes":90,"priority":2,"tags":[],"notes":"","order":2}'

curl -X POST https://your-domain.example/api/assignments \
  -H "X-API-Key: $MY_API_KEY" \
  -H "X-State-Version: $NEW_STATE_VERSION" \
  -H "content-type: application/json" \
  -d '{"kind":"case","targetId":"case_example_1","residentId":"RESIDENT_ID"}'
```

Fetch the updated version after creating the case before assigning a resident. Scheduler text must contain no patient identifiers.

For external tools, you can enable API-key auth by setting `ADMIN_API_KEY` and/or `VIEWER_API_KEY`:

```bash
curl -H "X-API-Key: $ADMIN_API_KEY" https://your-domain.example/api/state
```

Roles:

- Admin API key: full read/write access, plus creation of `resident`, `attending`, and `student` browser accounts.
- Viewer API key: read access.

Browser logins use username/password credentials:

```bash
curl -X POST https://your-domain.example/api/auth/login \
  -H "content-type: application/json" \
  -d '{"username":"admin","password":"..."}'
```

The response token can be passed as `Authorization: Bearer <token>`. MCP/tools can use `X-API-Key` when API keys are configured.

Seeded browser users are `admin` plus resident-linked accounts for account-eligible residents. Named residents use first-initial-plus-last-name usernames such as `aadeleke`. When no exact username exists, login also accepts one accidental alphabetic middle initial immediately after the first initial (for example, `jsrudderow` for `jrudderow`); the account's correct password is still required. Off-service rotators from outside programs are kept as assignable-only residents unless `accountEligible` is enabled, while Plastic Surgery (`Pl Sx`) rotators are account-eligible by default. No `guest` account is seeded. The initial admin password comes from `ADMIN_PASSWORD` when the user store is first created; seeded resident accounts use `SEED_USER_PASSWORD` only if you set it privately. Passwords are stored as `scrypt` hashes in `USER_STORE_PATH` and cannot be read back. New-user creation and admin resets can generate a temporary password that is returned once and opens the password-change screen on every login until the user chooses a new password; the user can skip for now and use the planner for the current session only.

The admin Users tab can add/delete users one at a time or in bulk, generate temporary passwords, copy privileges from another user, and grant per-service privileges. A student account is case-assignable, and its egg icon opens [Surgemon](https://surgemon.com/) rather than the Tamagotchi. Residents and attendings may also receive the Advanced editor setting (`canBuildCall`), which unlocks Call Builder and editing in Blocks; all signed-in accounts can browse Blocks.

- `view`: read-only.
- `request`: can submit coverage calendar edit requests for that service.
- `edit`: can directly edit service assignments and coverage entries, and approve/deny requests for that service.

User listing and non-admin privilege changes accept either a logged-in admin browser-session bearer token or `ADMIN_API_KEY`. API-key updates may change fields such as `servicePrivileges`, `canAddContacts`, and `canBuildCall`, but cannot modify an admin browser account, change account roles, or relink attending identities. Account deletion still requires a logged-in admin browser session:

```text
GET    /api/users
POST   /api/users
POST   /api/users/bulk
PATCH  /api/users/:username
PATCH  /api/users/:username/password
DELETE /api/users/:username
```

For `POST /api/users` and `POST /api/users/bulk`, use `accountType: "app"`, `accountType: "resident"`, `accountType: "attending"`, or `accountType: "student"`. A student account automatically creates a linked, case-assignable Student roster entry and cannot be assigned to blocks, call, or rounding. New accounts default to view-only service privileges. Set permissions with `servicePrivileges`; residents and attendings may set `canBuildCall: true` for Advanced editor access. An `attending` account must include an existing planner `attendingId`. Set `temporaryPassword` to choose the first-login password. If both `password` and `temporaryPassword` are omitted, the temporary password is `schroeder1`, returned once, and opens the password-change screen on every login until the user changes it. `POST /api/me/password/skip` lets that current session use the planner without changing the stored requirement.

`PATCH /api/users/:username/password` accepts an admin browser token or `ADMIN_API_KEY`. The API key cannot reset the built-in `admin` browser account. Omit the body to generate a random temporary password, or send `{ "temporaryPassword": "..." }` to choose it. The response returns the temporary password once and invalidates existing bearer sessions for that user.

Grant Call Builder access to an existing non-admin account:

```bash
curl -X PATCH https://your-domain.example/api/users/jsmith \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{"canBuildCall":true}'
```

Admins can read and partially update the assistant's persisted AI settings with `GET/PATCH /api/admin/chat-settings`. Supported fields are `chatProvider` (`openai` or `openrouter`), `primaryModel`, ordered `fallbackModels`, `transcriptionModel`, `voiceModel`, `voiceName`, `elevenLabsModel`, and `elevenLabsVoiceIds`; provider API keys remain environment-only. Changing `chatProvider` without model fields resets the text models to that provider's defaults.

Spoken assistant output uses `GET /api/chat/voice/quota` for the signed-in user's allowance and `POST /api/chat/speech` with `{ "input": "final assistant text", "voicePreset": 1 }` to return an MP3. Presets 1–5 use the configured ElevenLabs model and ordered voice ids. `PATCH /api/me/voice-preset` with `{ "preferredVoicePreset": 1 }` stores that browser user's default selection for future sign-ins. Every user starts with 12 spoken responses per Eastern-time day. An admin browser session or admin API key can read, change, and reset a user's quota at `/api/admin/users/{username}/voice-quota`. See the [ElevenLabs TTS API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).

Call Builder users generate schedules through `POST /api/call-builder/generate` with `{ "blockNumber": 3 }`. Optional `lockedAssignments` are treated as hard choices and `baselineAssignments` are used only as the final minimum-change tie-breaker. A PGY-4/5 resident may fill either a `senior` or `mid-level` assignment; other PGY levels retain their normal position. The hierarchy first minimizes burdens above two call equivalents, then minimizes PGY-4/5 mid-level cross-coverage, so chiefs cover mid-level call only when needed to avoid a worse load result. The local CP-SAT solver returns an independently validated schedule plus `solverSummary`, including whether optimality was proven and the result of each hierarchical goal. Contradictory locks return `422`. `POST /api/call-builder/suggest` accepts the current assignments and returns a coordinated minimum-change improvement when one exists.

Call Builder users save shared schedule snapshots through `POST /api/call-builder/drafts` with `{ "blockNumber": 3, "assignments": [...], "solverSummary": {...} }`. Saving a draft does not change `coverageEntries` or the CALL tab. The server stores a validation snapshot alongside the optional solver audit. `PATCH /api/call-builder/drafts/:id` with `{ "isMain": true }` makes that snapshot the sole default draft for its block; `false` clears it. All Call Builder users may select the main draft, but `DELETE /api/call-builder/drafts/:id` succeeds only for the username that originally saved that draft. Non-Call-Builder users receive no `callScheduleDrafts` in their filtered planner state.

Residents submit call preferences through `POST /api/call-off-requests`. Each resident may have one `priority` and one `secondary` request per rotation block, while requests in other blocks remain intact. Replacing an existing priority request requires `overrideExistingPriority: true`; the replacement receives a fresh `createdAt` timestamp. Scheduling protects priority requests before secondary requests. Within either tier it favors PGY-4/5, then PGY-2/3, then PGY-1, with earlier `createdAt` timestamps favored within the same seniority group.

Create a regular user with the admin API key:

```bash
curl -X POST https://your-domain.example/api/users \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "username":"jsmith",
    "displayName":"Jamie Smith",
    "accountType":"resident",
    "servicePrivileges":{"Davies":"request","Berry":"view"}
  }'
```

Bulk creation uses this shape:

```json
{
  "users": [
    {
      "username": "jsmith",
      "displayName": "Jamie Smith",
      "accountType": "resident",
      "servicePrivileges": { "Davies": "request", "Berry": "view" }
    }
  ]
}
```

## Discovery

Agents can fetch the public quick guide without credentials:

```text
GET /agent
GET /api
GET /api/agent-guide
```

`/agent` is a readable landing page explaining resident call, ACS and Practice attending call, rotation blocks, and the main API routes. The health check links to it as `agentPage` and to the JSON guide as `agentGuide`.

OpenAPI JSON is served by the app:

```text
GET /api/openapi.json
```

Human landing page:

```text
GET /api/docs
```

## Main residency calendar events and conferences

```text
GET    /api/calendar-events
GET    /api/calendar-events?startDate=2026-10-01&endDate=2026-10-31
POST   /api/calendar-events
PATCH  /api/calendar-events/:id
DELETE /api/calendar-events/:id
```

Authenticated users can read all residency events. Writes require an admin account or admin API key because the calendar is residency-wide. Send `X-State-Version`. POST/PATCH/DELETE return updated `PlannerState`, including `calendarEvents` and the next `version`. GET returns `{ version, calendarEvents }`; with both date parameters it also returns expanded `occurrences`, each with `eventId` and its occurrence date. The inclusive range must be ordered and at most 366 days apart.

Example POST body (illustrative, not actual conference details):

```json
{
  "id": "conference_example",
  "title": "Journal Club",
  "date": "2026-10-14",
  "startTime": "17:00",
  "meetingUrl": "https://teams.microsoft.com/l/meetup-join/EXAMPLE",
  "recurrence": { "frequency": "monthly", "weekOfMonth": 2, "daysOfWeek": [3] }
}
```

Only `title` and `date` are required. Omit unknown `location`, `startTime`, `endTime`, `meetingUrl`, and `description`; do not invent values. Times are 24-hour `HH:mm` in `America/New_York`. A supplied end time requires a start time and must be later that same day. Meeting URLs must use HTTPS. Optional stable `id` values help imports recover from timeouts: duplicate ids return 409; read back before retrying and PATCH a matched event instead of duplicating it.

Recurrence supports `weekly` and `monthly`, optional `interval` (default 1), and inclusive `untilDate`. `daysOfWeek` uses Sunday=0 through Saturday=6; omitted weekdays default to the weekday of `date`. Weekly intervals are anchored to the Sunday of the date's week. Monthly without `weekOfMonth` repeats on the same day number (and skips months lacking that day). Monthly `weekOfMonth` 1–5 or -1 (last) selects the nth weekday; the example is the second Wednesday. `date` is the first eligible day; occurrences never precede it.

PATCH preserves omitted fields; `null` clears optional fields, including recurrence. Changes apply to the entire series. The default Friday M&M series is stored as `calendar_friday_mm`; PATCH that event to add supplied times/location/Teams link. Deleting the series removes it permanently. Events render on **Main residency calendar**, alongside existing generic `kind: "note"` coverage entries; they do not appear on **Service rounding calendar**.

A conference event does not mark a resident absent. Resident vacation/conference leave uses existing dated `residents[].vacation`, `residents[].unavailable`, or `kind: "off"` coverage entries. Resolve resident IDs from state and require exact absence dates. An unknown Journal Club end time/location does not prevent posting that event, but unknown Goldman absence dates prevent entering that absence.

## Contacts Directory

Published contacts are available to signed-in users and API keys. A normal browser account creates a pending request; admins and accounts granted `canAddContacts: true` publish immediately. The admin API key also publishes immediately.

```text
GET    /api/contacts
POST   /api/contacts
PATCH  /api/contacts/:id                         # admin
DELETE /api/contacts/:id                         # admin
POST   /api/contact-requests/:id/approve         # admin
POST   /api/contact-requests/:id/reject          # admin
```

Add a contact through the API:

```bash
curl -X POST https://your-domain.example/api/contacts \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "name":"OR Front Desk",
    "phoneNumber":"(540) 555-0123",
    "alternatePhoneNumbers":["(540) 555-0456"],
    "aliases":["OR desk","operating room control"],
    "category":"Perioperative",
    "directoryType":"Hospital",
    "facility":"RMH",
    "building":"Main hospital",
    "importance":"essential",
    "organization":"Hospital Directory"
  }'
```

The response header `X-Contact-Disposition` is `added` for direct publishing or `requested` when approval is required. Hospital contacts default to facility `RMH`; supported facilities are `RMH`, `NRV`, `FMH`, `Giles`, `Tazewell`, and `Rockbridge`. Contacts may also carry a building/location, search aliases, and `importance` (`essential` or `extended`). `PATCH /api/contacts/:id` accepts those same fields and requires admin access. The browser uses contact fields to generate a vCard 3.0 `.vcf` containing `FN`, `ORG`, each `TEL`, `CATEGORIES`, and `UID`, suitable for iPhone contact import.

## Residency Wiki

The server stores a linked, revisioned institutional wiki in `state.wikiArticles`. Authenticated users may search and read published articles. Draft, review, and archived content is admin-only. Only an admin browser session or `ADMIN_API_KEY` may write knowledge or provenance records:

```text
GET    /api/wiki
GET    /api/wiki?query=FMH+coverage
GET    /api/wiki?includeUnpublished=true       # admin only
GET    /api/wiki/:slug
POST   /api/wiki
PATCH  /api/wiki/:slug
DELETE /api/wiki/:slug

GET    /api/wiki/export                        # admin only
GET    /api/wiki/changes?after=<wikiRevision>  # admin only
GET    /api/wiki/sources                       # admin only
GET    /api/wiki/sources/:sourceId/file        # authenticated; published references only for non-admins
PUT    /api/wiki/sources/:sourceId/file        # admin only; binary hash must match source
DELETE /api/wiki/sources/:sourceId/file        # admin only
POST   /api/wiki/sync/preview                  # admin only, no write
POST   /api/wiki/sync/apply                    # admin only, transactional
```

Articles have a stable `slug`, title, concise summary, body, category, aliases, tags, and outbound `links` containing other article slugs. They also carry `status`, `authority`, an article `revision`, a semantic `contentHash`, and `sourceRefs`. A single-article read returns resolved outbound links and backlinks so tools can traverse the knowledge graph without loading the entire wiki. Renaming a slug updates inbound links; deleting an article removes them.

Use one of these authorities: `program-reference`, `institutional-policy`, `attending-preference`, `workflow`, or `educational-template`. Published clinical knowledge requires `owner`, `reviewedBy`, `reviewedAt`, and at least one source reference; `reviewDueAt` is recommended. Source records retain source type, author/origin, effective date, capture time, and a SHA-256 hash. Sources selected as resident-useful reference artifacts also carry `referenceFile` metadata and a protected `downloadUrl`; other raw sources stay only in the private local workspace.

Upload a retained file as the raw request body with `Content-Type` and a URI-encoded `X-Wiki-Filename`. Its SHA-256 must equal the source `contentHash`, and the body is limited to 25 MB. Admin API keys may manage files. Ordinary authenticated users may download one only if a published article references that source. Files referenced only by draft/review articles remain admin-only.

Ordinary single-article writes use the planner's optional `X-State-Version` optimistic-concurrency header. Bulk sync uses the independent `wikiRevision`: export or pull the current revision, send it as `baseRevision` to preview/apply, and pull again if the server returns `409`. The apply endpoint validates the entire knowledge graph and commits all article/source changes as one state update.

Example:

```bash
curl -X POST https://your-domain.example/api/wiki \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "slug":"workflow-example",
    "title":"Example Workflow",
    "summary":"Locally verified steps for an example workflow.",
    "body":"Add concise verified steps here.",
    "category":"workflow",
    "status":"draft",
    "authority":"workflow",
    "aliases":["example task"],
    "tags":["workflow"],
    "links":["workflows"],
    "owner":"Residency program"
  }'
```

The local authoring CLI implements source ingestion, review gates, semantic diff, conflict detection, and sync. See [WIKI_INGESTION.md](WIKI_INGESTION.md).

## Core Read Endpoints

```text
GET /api/state
GET /api/weeks/:weekId/schedule
GET /api/weeks/:weekId/schedule?service=Davies
GET /api/weeks/:weekId/warnings
GET /api/weeks/:weekId/uncovered-message
GET /api/weeks/:weekId/uncovered-message?date=2026-07-02
GET /api/weeks/:weekId/uncovered-message?service=Davies&date=2026-07-02
GET /api/residents/:residentId/calendar.ics?token=<browser-token>
```

`/api/state` returns the complete persisted planner state and is usually the best first call for tools.

`PlannerState` includes `version` and `updatedAt`. Send `X-State-Version: <version>` on mutating requests. If another client has saved first, the API returns `409` with `currentVersion`; refetch `/api/state`, reapply the intended change to the fresh state, and retry.

Browser clients can subscribe to live state changes with:

```text
GET /api/events?token=<browser bearer token>
```

`/api/weeks/:weekId/schedule` returns computed case times, assignments, uncovered cases, and warnings.

`/api/residents/:residentId/calendar.ics` returns a resident-specific ICS feed containing OR, clinic, call, rounding, off, and note entries. Admins can export any resident; non-admin browser users can export only the resident linked by `residents[].username`. Residents also support editable `aliases` for alternate display names.

The app supports service lines `ICU`, `Gilbert`, `Vascular`, `Davies`, `Berry`, `Ferrara`, `Fogel`, `Breast`, `NRV`, `Peds`, and `ENDO`. Use the optional `service` query parameter for schedule, warning, uncovered-message, and suggestion endpoints to match the browser's selected service-line view. Attendings have one OR `service` plus optional `coverageLines`, `email`, aliases, and `qgendaStaffId`; residents have editable `serviceTags` plus a dated `rotationSchedule`. An attending login account links to one of these records through `attendingId`. Off-service residents can also carry `rosterKind: "off-service"`, `sourceProgram`, `sourceProgramAbbreviation` such as `EM` or `Pl Sx`, and `accountEligible: false` when they should be manually selectable without seeded login accounts. A case-covering minimally invasive fellow uses `designation: "minimally-invasive-fellow"`; normalization fixes that profile to `trainingLevel: "Fellow"`, Davies service for the full year, and excludes it from resident call while retaining OR/clinic assignment behavior.

Breast is a separate OR/clinic service designation. For resident call scheduling, Breast and Fogel are treated as one team in weekend service-separation rules.

Calendar call entries are shared across all services. Surgery call uses `kind: "call"` with one `residentId` from `state.residents` for each `callPosition`: `senior`, `mid-level`, and `intern`. The one SCC/ICU resident is an additional call entry with `note: "SCC"` or `note: "ICU"` and no `callPosition`. Call `note` must otherwise be blank; do not store role labels, source text, or pasted names there.

Legacy `kind: "attending-call"` entries are migrated into the dedicated attending-coverage collection. New integrations should use `/api/attending-coverage`.

## Attending Coverage And QGenda

See [the full attending-call contract](ATTENDING_COVERAGE.md) for category discovery, aliases, compact display, explicit New York boundaries, timed-shift exceptions, dedicated SecondCall backup, call-only roster creation, safe retries and the October 12 fixture.

`state.attendingCoverageAssignments` is the canonical attending call roster. Its coverage lines are `EGS`, `Trauma`, `SCC`, `ACS`, `Practice`, `Vascular`, `Pediatrics`, and `NRV`; `Elective` is accepted by the API as an alias and is stored canonically as `Practice`. `NRV` represents the separate New River Valley/Christiansburg surgeon call line. Roles are `primary` or `backup`; shifts are `day`, `night`, `24h`, or `weekend`. The EGS Night, Trauma Night, and SCC Night tasks are represented once as primary `ACS` night call.

Practice/Elective, Vascular, Pediatrics, and NRV are independent call lines. Every date—including Friday, Saturday, and Sunday—can have its own `day` and `night` assignment. Resolution follows these rules: an exact date/shift wins; an unassigned night inherits that date's untimed effective day surgeon; and an unassigned Friday, Saturday, or Sunday inherits the nearest configured day in that same weekend. A Friday `weekend` assignment remains supported as backward-compatible shorthand through Monday 6 AM; it begins Friday morning for NRV and Friday 5 PM for Practice, Vascular, and Pediatrics. Daily assignments override shorthand. These lines are available in the expanded Call-day team, in muted calendar labels, and to the schedule assistant, but are excluded from rounding coverage.

An admin browser session or admin API key can add the Christiansburg surgeons through `POST /api/entities/attendings`. Supply a unique `id`, `name`, `service: "NRV"`, `coverageLines: ["NRV"]`, and `priority`. This roster record is sufficient for call assignment; create a separate attending browser account only when that surgeon needs to sign in.

```text
GET    /api/attending-coverage?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&line=Practice
POST   /api/attending-coverage
PATCH  /api/attending-coverage/:id
DELETE /api/attending-coverage/:id
POST   /api/integrations/qgenda/sync
```

When both dates are supplied to `GET /api/attending-coverage`, the response includes `effectiveCoverage` in addition to the canonical stored rows. It identifies night-to-day and weekend-day inheritance, expands shorthand weekend rows, and includes the Monday `earlyMorningUntil6am` handoff period, so API readers do not need to reproduce those rules.

Create a practice-call assignment for the minimally invasive fellow with an admin API key:

```bash
curl -X POST https://your-domain.example/api/attending-coverage \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "date":"2026-08-07",
    "line":"Practice",
    "shift":"weekend",
    "role":"primary",
    "fellowResidentId":"res_mi_fellow",
    "note":""
  }'
```

API-key entries receive `source: "api"`; entries created in the admin UI receive `source: "manual"`. Send exactly one of `attendingId` or `fellowResidentId`. Use `fellowResidentId` for a minimally invasive fellow on Breast or Foregut (`day`, `night`, or `24h`), or on primary Practice `weekend` coverage starting Friday. When switching provider types on PATCH, set the previous provider field to `null`. A date/line/shift/role slot may only be assigned once. For Practice/Elective, Vascular, Pediatrics, and NRV, send a `day` and optional distinct `night` row for any date, including each weekend date. Omit `night` when it is the same as the untimed effective day surgeon. Timed day rows never create night coverage; supply explicit night hours separately. For NRV, a Friday day row naturally carries across missing weekend rows and through Monday morning; one-off daily or night rows override only the specified periods. The Friday `weekend` row is optional shorthand rather than a requirement. QGenda-owned entries cannot be patched or deleted locally because the next sync would replace them; make those changes in QGenda and sync again.

The server reads the configured published QGenda schedule daily around 03:00 in `QGENDA_SYNC_TIME_ZONE` (default `America/New_York`). The supplied schedule's EGS Day, Trauma Day, SCC Day, EGS/Trauma/SCC Night, Backup Day, and Backup Night tasks are normalized into this collection. Each import is transactional: an invalid or inconsistent ACS-night triplet leaves the prior assignments unchanged and records the failed sync status in `state.qgendaSync`.

```dotenv
QGENDA_SYNC_ENABLED=true
QGENDA_PUBLIC_LINK_URL=https://app.qgenda.com/Link/view?linkKey=...
QGENDA_SYNC_TIME_ZONE=America/New_York
QGENDA_SYNC_MONTHS_PAST=1
QGENDA_SYNC_MONTHS_FUTURE=3
QGENDA_SYNC_ON_START=true
```

The server also synchronizes once on every process startup, including after a rebuild or deployment restart. This is enabled by default; set `QGENDA_SYNC_ON_START=false` only when startup synchronization must be suppressed. Admins can use the Call tab's **Sync now** action or call `POST /api/integrations/qgenda/sync`. If QGenda changes task or staff identifiers, override the checked-in defaults with `QGENDA_PUBLIC_TASK_MAP_JSON` or `QGENDA_PUBLIC_STAFF_MAP_JSON` rather than changing importer code.

Calendar `rounding` entries are service-specific and can have multiple residents on the same Saturday-Sunday date; set `coverageEntries[].serviceLine` when the rounder should count for a service other than the resident's dated rotation. Create additional coverage entries with `POST /api/coverage-entries`; patch or delete a specific `coverageEntries[].id` to change an existing assignment.

## ✨⭐️ Chart

```text
POST /api/gold-stars
```

Any logged-in browser account can award one weekly star to a resident. The server computes the current Monday-starting week, rejects self-awards for resident-linked accounts, and rejects a second award from the same account in that week. User-facing tools should display weekly recipient counts and should not surface giver identity.

## Calendar Requests, Trades, and Profile Requests

```text
POST /api/coverage-requests
POST /api/coverage-requests/:id/approve
POST /api/coverage-requests/:id/deny
DELETE /api/coverage-requests/:id
```

Default calendar requests require `request` or `edit` privilege for `serviceLine` and are approved or denied by a service editor. Resident call trades use `requestType: "resident-trade"` and must come from the logged-in resident who owns `entryId`; `targetResidentId` can accept or deny. Include `swapEntryId` to swap two call or rounding entries, or omit it for a one-way handoff.

Resident profile requests use `requestType: "resident-profile"` and let a linked resident request a display-name or alias change. Only admins can approve or deny these requests; approved requests update `residents[].name` and `residents[].aliases`.

Admins can remove accidental or obsolete request records with `DELETE /api/coverage-requests/:id`. Deleting a request removes it from the log without approving, denying, or applying it.

```json
{
  "requestType": "resident-profile",
  "action": "update",
  "targetResidentId": "res_fellow",
  "requestedResidentProfile": {
    "residentId": "res_fellow",
    "name": "Dayo Adeleke",
    "aliases": ["Adedayo Adeleke", "A Adeleke"]
  },
  "message": "Preferred display name"
}
```

## Entity Collections

Admin-only generic entity endpoints:

```text
POST   /api/entities/:collection
PATCH  /api/entities/:collection/:id
DELETE /api/entities/:collection/:id
```

Allowed collections:

```text
hospitals
attendings
residents
procedureDefaults
weeks
attendingBlocks
cases
clinicSessions
```

Free-text scheduler fields are no-PHI. The server rejects obvious patient identifiers in procedure labels, block/case notes, calendar notes, request messages, and similar scheduler write fields.

## Useful Shapes

Create an attending OR block:

```bash
curl -X POST https://your-domain.example/api/entities/attendingBlocks \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "id": "block_2026_07_02_bower_ccasc",
    "weekId": "week_2026_06_29",
    "date": "2026-07-02",
    "attendingId": "att_9f4a9822",
    "hospitalId": "hosp_1657f72b",
    "firstCaseStartTime": "07:30",
    "notes": ""
  }'
```

Create a case:

```bash
curl -X POST https://your-domain.example/api/entities/cases \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "id": "case_unique_id",
    "blockId": "block_2026_07_02_bower_ccasc",
    "procedureLabel": "Lap ventral hernia",
    "durationMinutes": 80,
    "priority": 3,
    "tags": ["hernia", "laparoscopic"],
    "notes": "",
    "order": 4
  }'
```

Patch a case name or duration:

```bash
curl -X PATCH https://your-domain.example/api/entities/cases/case_unique_id \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{"procedureLabel":"Lap ventral hernia","durationMinutes":90}'
```

Create a clinic session. Use `isProcedure: true` for a procedure clinic; schedule displays use the attending name, for example `Bower procedure clinic`.

```bash
curl -X POST https://your-domain.example/api/entities/clinicSessions \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "id": "clinic_2026_07_02_bower",
    "weekId": "week_2026_06_29",
    "date": "2026-07-02",
    "startTime": "13:00",
    "endTime": "17:00",
    "attendingId": "att_9f4a9822",
    "service": "Davies",
    "location": "University Hospital Clinic",
    "hospitalId": "hosp_1657f72b",
    "capacity": 1,
    "isProcedure": true
  }'
```

Assign a resident to a case:

```bash
curl -X POST https://your-domain.example/api/assignments \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "kind": "case",
    "targetId": "case_unique_id",
    "residentId": "res_andrew_schroeder",
    "locked": false
  }'
```

Posting another case assignment with the same `targetId` and a different `residentId` adds a co-assigned resident. Duplicate resident/case pairs are rejected.

Assign a resident to a block:

```bash
curl -X POST https://your-domain.example/api/assignments \
  -H "X-API-Key: $ADMIN_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "kind": "block",
    "targetId": "block_2026_07_02_bower_ccasc",
    "residentId": "res_andrew_schroeder"
  }'
```

Creating a block assignment clears individual case assignments inside that block so the scheduler does not double-count overlap.

Viewer claim for uncovered coverage:

```bash
curl -X POST https://your-domain.example/api/claims \
  -H "X-API-Key: $VIEWER_API_KEY" \
  -H "content-type: application/json" \
  -d '{
    "scope": "case",
    "targetId": "case_unique_id",
    "residentId": "res_andrew_schroeder"
  }'
```

Run schedule suggestion:

```bash
curl -X POST 'https://your-domain.example/api/weeks/week_2026_06_29/suggest?service=Davies' \
  -H "X-API-Key: $ADMIN_API_KEY"
```

## MCP Server Notes

Recommended MCP tools:

- `get_planner_state`: `GET /api/state`
- `get_week_schedule`: `GET /api/weeks/{weekId}/schedule`
- `create_entity`: `POST /api/entities/{collection}`
- `patch_entity`: `PATCH /api/entities/{collection}/{id}`
- `delete_entity`: `DELETE /api/entities/{collection}/{id}`
- `assign_resident`: `POST /api/assignments`
- `delete_assignment`: `DELETE /api/assignments/{id}`
- `claim_coverage`: `POST /api/claims`
- `submit_coverage_request`: `POST /api/coverage-requests`
- `resolve_coverage_request`: `POST /api/coverage-requests/{id}/approve` or `/deny`
- `delete_coverage_request`: `DELETE /api/coverage-requests/{id}`

MCP safety defaults:

- Use the viewer key for read-only tools.
- Use the admin key only for tools that intentionally mutate schedule data.
- Fetch `/api/state` before mutating so the tool can resolve actual ids.
- Never send patient names, MRNs, DOBs, or PHI.

### Change inherited coverage for one case

A service editor can PATCH `/api/assignments/{blockAssignmentId}` with `caseId` and `residentId` to change only one case in that block. Use an empty `residentId` to clear that case’s inherited coverage. The server atomically replaces the block assignment with individual case assignments, preserving the original resident on sibling cases and retaining other directly assigned residents. The case must belong to that block; normal service permissions, availability checks, and state-version concurrency checks apply. Omit `caseId` to change the entire block as before.

## APP rosters and self-service coverage

An admin browser session can use `POST /api/admin/app-roster` with the current `X-State-Version`. Send `kind` as `group` or `provider`, a planner `service` and a schedule `name`. Supply an existing `id` to edit. A provider can have a `groupId` in the same service, a full `label`, `phoneNumber` and `email`. Omitting the group ID places the profile at service level. Profile moves transfer all shifts, including historical shifts.

Read the resulting `appTeams` from planner state. Use a provider ID as `appProviderId` when creating or updating an APP login. A null link on update removes publishing access. A linked APP browser session can use `PATCH /api/me/app-coverage` with its own `providerId` and up to seven changes. Each change contains `date`, `expected` and `value`. Shift values are `working`, `off`, an empty string for no listing, or a same-day Eastern range such as `08:00–15:30`. Conflict responses require reviewing the latest schedule.
