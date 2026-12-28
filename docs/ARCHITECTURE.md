# Mobile Architecture

## Overview

Tafarina Mobile is an Expo/React Native application written in TypeScript. Expo Router uses the files in `app/` as routes; the entry point `app/index.tsx` opens the home screen when a session token is stored, and the login screen otherwise. The shared source is grouped under `src/`.

```text
                    stored token
app/index.tsx ────────────────────────────────────┐
      │ no token                                  ▼
      └────────> app/login.tsx ──signs in──> app/home.tsx ──opens──> app/incident/[id].tsx, new.tsx, edit/[id].tsx
                       │                          │                          │
                       └────────────┬─────────────┴──────────────────────────┘
                                    ▼
                               src/api.ts ──token──> src/session.ts
                               ├── /api/auth/login   (Expo SecureStore)
                               ├── /api/auth/me
                               ├── /api/auth/logout
                               ├── /api/incidents (register, one page; create), /api/incidents/{id} (read, update)
                               ├── /api/incidents/transitions, /api/incidents/{id}/family, /api/incidents/{id}/parent
                               ├── /api/requests (register, record, create, update, transitions, tasks, satisfaction)
                               ├── /api/request-catalog
                               ├── /api/problems, /api/changes (register, record; read-only)
                               ├── /api/comments (read, add), /api/audit, /api/links (read, add, remove)
                               ├── /api/notifications (read, mark read), /api/knowledge, /api/search, /api/links/resolve
                               ├── /api/perimeters, /api/categories, /api/services, /api/directory/search
                               └── /api/organisation (+ /logo), no session
                                    │
                                    ▼
                               src/http.ts ──────> Tafarina API (parent server)
```

## Navigation and Screens

On a wide screen (a tablet, a phone in landscape), the content of every screen keeps a readable width, centred (`readable` in `src/layout.ts`: 760 points, 480 for the sign-in form), and the home screen puts three to five counters on a row (`tilesPerRow`). The app follows the orientation of the device (`orientation: default` in `app.json`); `supportsTablet` was already set for iOS.


- `app/_layout.tsx` configures the global Stack navigator, the dark screen background, and the light status bar.
- `app/index.tsx` starts loading the organisation, reads the stored token and redirects to `/home` or `/login`.
- `app/login.tsx` collects credentials, calls `api.login`, stores the token, then replaces the route with `/home`. When the organisation has set its identity, the screen is co-branded: its logo and name, "with Tafarina", its sign-in message and its support contact (mail, phone and link actions).
- `app/home.tsx` is the incident register, with the counters above it. Search (reference or title), the views (mine, major, SLA at risk, which combine: "All" is none of them), a person or a group of the directory the incidents are assigned to (`owner`, `ownerOf`; "Mine" is `owner=me`, so the two exclude each other), a status filter and the order (`sort`: newest first by default, priority, status) are sent to the API, which applies them; `src/register.ts` holds the views and the orders. A Tafarina that does not know `sort` (v1.1.1) answers newest first: `inOrder` checks the page against the order asked, and the screen then says that the register is not sorted rather than claim an order the list does not have. The filters and the order of every register are kept for the next session (`src/filterMemory.ts`, `src/filterStore.ts`, in the secure store): read at once when the register opens, so the first load already uses them, checked against the statuses and orders the register offers, and left aside when they were kept for another server; a counter of the home screen takes precedence. A counter sets one view and the status, and keeps the order; the list loads 20 incidents, then 20 more on request, and shows how many of the total are loaded. The filters stay while an incident is open; coming back refreshes the list in place. Only the answer to the latest request is shown. A card of an open incident that is not the user's offers to take it (`quickActionFor`: the same "take" action as on the incident screen, sent over the incident read just before the write); the incident as saved replaces the card and the counters are read again, and a refusal of the API shows on the card.
- `app/incident/[id].tsx` shows one incident: status and SLA state, actions, description, assignment, classification, times, resolution and comments, with a form to add one. An incident that does not exist or is outside the user's perimeters is the same HTTP 404. Comments that fail to load leave the incident readable.
- `app/incident/new.tsx` reports an incident. Services in service, active categories and the account's perimeters are read from the API; a list that is empty or cannot be read leaves its field out, and the perimeter is asked only when the account has several. The created incident replaces the form in the stack.
- `app/incident/edit/[id].tsx` edits an open incident with the same form (`src/incidentForm.tsx`), without the perimeter. Coming back, the incident screen loads again in place.
- `app/request/new.tsx` submits a service request, reached from the register of requests: the models of the catalogue, each with its description and what it promises, or "Something else". A catalogue that is empty or cannot be read leaves the free request. The request is for the user, or for a person found in the directory (`requestedFor`, `src/directorySearch.tsx` without the groups); without one, the API names the user. The created request replaces the form in the stack.
- `app/records/[practice]/index.tsx` and `app/records/[practice]/[id].tsx` show the other practices: service requests, which can be handled, and problems and changes, read-only, reached from the top of the home screen. One register screen and one record screen serve the three; an unknown practice name in the address shows "Unknown page".
- `app/account.tsx`, opened from the top of the home screen, shows who is signed in (name, account, role, and the role on each perimeter in service, from `GET /api/perimeters`; the section is left out when the list cannot be read), the server (organisation, address, time zone) and the app (version, licence, source), and signs out: the token is deleted from the device, the API is told, and the user returns to login.
- `src/sessionGuard.ts` gives every signed-in screen the same answer to a failed call: a missing or rejected token (HTTP 401) clears the local session and returns the user to login; any other failure is a message with a retry action.

The screens are React Native components and use `SafeAreaView` to account for system areas. Expo Router provides declarative navigation.

## Network Access

`src/api.ts` reads `EXPO_PUBLIC_API_URL` and uses `http://localhost:8080`, the API port of the parent Docker Compose stack, as the default. The client adds the `/api` prefix, the `X-Tafarina: 1` header, and the `Authorization: Bearer` header when a token is available. Login sends `returnToken: true`, so the API returns the session token in the response body in addition to its cookie.

The signed-in functions of `api` retrieve the token from session storage before making requests. `src/http.ts` makes every call and turns every failure into an `ApiError` carrying the HTTP status; screens branch on that status, never on the message text. Status `0` means no usable answer: unreachable server, no answer within 20 seconds, or an answer that is not JSON (a wrong address that returns a web page). An HTTP error shows the message of the API when it gives one (in French, the language of the server), a readable English one otherwise (the API answers 403 and 404 without a message).

The register is read one page at a time (`page`, `size`), its total from the `X-Total-Count` header. A Tafarina version without pagination ignores `page` and returns the whole register: the page is then cut in the app.

The closed values of the API (statuses, SLA states, impact, urgency, channels, resolution codes) are French words in the French edition of Tafarina (`main`) and English words in its English edition (`pub/en`). The app writes them as the French edition names them and reads them through `src/edition.ts`: `v`, `values`, `valueList` and `valueGraph` give the value of the server's edition at the time they are read, so the app compares and sends what the server uses. French to English is one to one or many to one ("Clos" and "Close" are both "Closed"), never ambiguous. The edition of a server is read once from its incident status graph (`GET /api/incidents/transitions`, keys "New"... or "Nouveau"...), before the first signed-in call, and kept for that server; a failure leaves the French edition and is asked again. `src/labels.ts` gives the English labels of the French values, which are the values of the English edition; an English value, like a value the app does not know, is shown unchanged.

## Counters

`src/dashboard.ts` lists the counters of the home screen. A counter is the total of a register filtered by the API: one row is asked (`page=1&size=1`) and `X-Total-Count` is read, so nothing is computed in the app. Its target carries the same filters, so the number and the list it opens always agree: a counter of incidents sets the view and the status of the register below it; a counter of requests opens their register with its filters preset by route parameters (an unknown status in the address is ignored). "Requests to approve", "Problems to qualify" and "Changes to authorise" are shown to manager and admin roles; a counter of another practice opens its register with its filters preset.

`app/indicators.tsx` shows the overview of the reporting of Tafarina (`GET /api/reports/dashboard/overview`, the last 30 days in the user's perimeters): health score and the factors that lower it, key figures, the last 14 days of volume as bars drawn with views, open work by priority. `src/indicators.ts` reads the answer defensively and words its French labels in English. The counters are read again each time the home screen comes to the front and on pull to refresh; one that fails shows a dash.

## History

The history of a record is the audit journal of Tafarina (`GET /api/audit?type=...&id=...`), newest first. It is read on request, from a button at the bottom of the record (`src/historySection.tsx`): one more call that few readers want. The journal names its actions in French and its fields by their API key; `src/history.ts` gives the English wording, writes an unknown key in words, and leaves a French text of the journal as it is (it names analyses and corrective actions). Values are shown with the labels of `src/labels.ts`, times in the organisation's time zone, long texts cut. Lines about fields that the API keeps for its own rules are left out. A change made by an optional feature of Tafarina names it ("via ...").

## My Work

`app/work.tsx` shows the lists of the web console (`GET /api/console?limit=5`, five rows and the total of each list): what is assigned or due to the user, then, for a manager, the steering lists. `src/work.ts` reads them whatever their shape (a record named by type and id with a reason, a problem, or a corrective action that opens the problem it belongs to), keeps the lists that hold something in the console's order, words the fixed reasons in English and leaves those with a date or a count as written. Rows of a type the app does not show (projects, improvements, agreements) are listed without opening; a longer list says how many more rows are in the web interface.

## Back to the Front

`useForeground` (`src/useForeground.ts`) listens to `AppState`: when the app comes back to the front after 30 seconds away at least (`backAfterAway` in `src/foreground.ts`: a call, another app, a locked screen), the home screen reads its list, counters and notifications again, a register its list, an incident or a record itself; a shorter absence changes nothing. Registers show when their list was last read (`formatClock`, in the organisation's time zone).

## Pinned and Recent

Opening an incident or a record notes it as viewed (`noteViewed` in `src/recentStore.ts`); "☆ Pin" at the top of a record pins or unpins it (`src/pinButton.tsx`). Both lists (`src/recent.ts`) belong to the server they were made on, keep ten records at most with their type, identifier, reference and a title cut to 50 characters, and are kept under separate keys of the secure store: some Android versions refuse a value above 2048 bytes. A pinned record takes its current reference and title when it is viewed again. `app/recent.tsx` lists the pinned records, then the recent ones, each opening its screen.

## Search

`app/search.tsx` takes a reference or words. A reference (`looksLikeReference` in `src/search.ts`: two to four letters, a dash, digits) is resolved first (`GET /api/links/resolve`, which answers 404 alike for an unknown reference and one outside the user's perimeters): the record opens when the app shows its type, otherwise the screen says it is in the web interface; an unresolved reference is then searched as words. Words search what Tafarina indexes for reuse (`GET /api/search`: published articles, known errors and resolved problems, resolved incidents), best match first, with the passage that matched. "People and teams" on the same screen searches the directory; choosing someone, or "Their incidents ›" under the owner of an incident, returns to the incident register (`router.dismissTo`, so that no second register is stacked) with route parameters (`ownerParams`, `assigneeOfParams` in `src/ownerLink.ts`) that set its "Assigned to" filter. Knowledge articles, configuration items and services are practices of `src/practices.ts` too, read and linked (a link to any of them opens it); their next review is a calendar date, shown as entered (`formatCalendarDate`, field kind `date`).

## Notifications

`app/notifications.tsx` lists the notifications Tafarina keeps for the user (`GET /api/notifications`: one per event, the 50 newest of the last 30 days, and the unread count), opened from "Inbox" on the home screen, which shows the unread count and reads it again each time the screen comes to the front. The server names events in French: `src/notifications.ts` gives the English wording of those it knows and leaves the others (some carry a date or a title) as they are. Opening a notification marks it read (`POST /api/notifications/{id}/read`; the same event of the same record is read with it, as the API does) and opens the record when the app shows its type; "Mark all as read" calls `/read-all`. A failure to mark one read only leaves it unread on the server.

## Links

A record shows what it is linked to, in a section above its comments (`src/linksSection.tsx`), read with the record and again whenever it is (pull to refresh, coming back to an incident, a status change of the incident). Links are read in both directions (`GET /api/links?type=...&id=...`). For an incident, its parent and its children come first (`GET /api/incidents/{id}/family`): one outage, where resolving the parent resolves its open children (Tafarina rule INC-16). `src/links.ts` groups the linked records by type, incidents, problems, changes and requests first, and says where each one opens: an incident in its screen, a request, a problem or a change in the record screen of its practice. The other types (configuration items, services, articles, agreements...) are listed without opening, since the app has no screen for them yet. A record of a perimeter the user does not see shows as such, without its reference or title (Tafarina rule PER-08). When the links fail, the record stays readable and the section says why; an expired session returns to sign-in.

The same section changes them, and is read again after each change. A record is linked by its reference (`POST /api/links`, typed in any case and with spaces: `referenceOf` sends it without spaces, in upper case); the API checks that the user sees both records and refuses a link to itself, a link that exists (HTTP 409) or a retired configuration item. "Remove a link…" puts the rows in a removal mode, each removal confirmed (`DELETE /api/links/{id}`); a record of another perimeter cannot be unlinked. An open incident with neither parent nor children is attached to a parent by its reference, and an open child detached after a confirmation (`PUT /api/incidents/{id}/parent`, `parentActionOf`); the API keeps one level, one perimeter, and no closed parent (Tafarina rule INC-16). A major incident that no problem is linked to says that it must be before it is resolved (Tafarina rule INC-15). The API's refusal is shown under the section, with its message. For an incident, a problem or an article, "Similar cases" asks `GET /api/search/similar` (the types Tafarina indexes) and lists those not linked yet (`unlinked` in `src/search.ts`), each opened or linked in one tap.

## Other Practices

The registers of Tafarina answer alike (`q`, `status`, `owner=me`, `sort`, `page`, `size`, `X-Total-Count`), so the three practices share the screens and `src/practices.ts` describes each one: the orders its API knows (newest first; requests by due date, a request without one last; problems by priority; all by status, in the order of the record's life), checked against the page as for incidents (`inOrder`), its path, its statuses in the order of the record's life, the statuses after which nothing more is expected, the badges of its register and the sections of its record. A field names the keys it reads (a display name, then an account name) and how it is shown: as it is, with its English label, as a time in the organisation's zone, as "Yes", or as a block of text. A field without a value is left out, and so is a section without a field. Adding a field of the API to a record is one line there.

A problem can be moved through its statuses by manager and admin roles (Tafarina lets only a manager change a problem): `src/problemUpdate.ts` builds the full body of `PUT /api/problems/{id}` from the problem read just before the write, and offers from the status graph (`GET /api/problems/transitions`) to take it, start the analysis, record the known error with its workaround, resolve with the root cause, close with a code allowed from the status it leaves, and reopen with a reason; `src/problemActions.tsx` shows them, and the API checks the conditions of each status (PRB-10 to PRB-13, PRB-20). Analyses and corrective actions stay in the web interface.

A change moves through its statuses the same way (`src/changeUpdate.ts`, `src/changeActions.tsx`, `PUT /api/changes/{id}`): assess with its plans, authorise or reject (offered to manager and admin roles), schedule, start the implementation, close with the outcome and, for an emergency or failed change, the post-implementation review. Planned times are typed in the organisation's zone and converted to instants (`instantFromLocal` in `src/time.ts`; `localInputOf` fills the fields with the times already planned); the actual start and end are dated when the implementation starts and when the change closes, unless they are already set. The API checks the rest (a configuration item linked before assessment, authorisation not by the requester, the advisory board for a normal change at high risk, freeze windows); advisory board approvals and schedule conflicts stay in the web interface.

A service request can be handled. `src/requestUpdate.ts` does for requests what `src/incidentUpdate.ts` does for incidents: the full body of `PUT /api/requests/{id}` built from the request read just before the write (the due time is sent exactly as it was read, because the API compares it to the stored one), and the actions offered from the status, the status graph (`GET /api/requests/transitions`), the role and who the request belongs to: approve and reject for manager and admin roles, start or take it once approved, mark as fulfilled for its owner, contest and confirm closure for its requester, cancel. Rejecting and contesting ask for their reason; cancelling asks for a confirmation, as it cannot be undone. `src/requestActions.tsx` shows them; the API's refusal is shown under the panel.

A submitted or approved request can be requalified by its requester or a manager (`canRequalify`, `RequalifyPanel` in `src/requestActions.tsx`, Tafarina rule REQ-12): the user chooses an incident or a change and gives the reason; `POST /api/requests/{id}/requalify` creates the record, links it and cancels the request, and the new record opens. The tasks of a request (`src/requestTasks.tsx`) are listed with their state and how many are still open: the API refuses to fulfil a request while one is. A task moves between to do, in progress, done and cancelled, its title and owner sent as they are; no move is offered once the request is fulfilled, closed, rejected or cancelled, as the API then refuses any change. A task can be added to an approved or running request. An approval may create the tasks of the request's catalogue model, so they are read again after every action.

A new request (`newRequestOf`) names its model, or what is asked and a title. With a model, an empty title takes the model's name, and the API takes from the model the requested item, the service, the due time, the owner group and, at approval, the tasks; a model without approval gives a request approved at once. The request is for the user who submits it.

Once a request is closed, its requester or beneficiary sees the satisfaction survey, a score from 1 to 5 and an optional comment, until it is answered.

## Acting on an Incident

The API has no partial update: `PUT /api/incidents/{id}` replaces every field. `api.updateIncident` therefore reads the incident again just before it writes, and `src/incidentUpdate.ts` builds the body from that fresh copy: the fields the action does not touch are sent as they are now, not as the screen loaded them. The test of `updateOf` lists every field of the body; a field added to the API's update body must be added there, or the app would erase it.

The same module says which actions an incident offers, from its status, its assignee and the status graph read from `GET /api/incidents/transitions` (the graph known to the app is used until then): take it or assign to me, assign to someone else, start, put on hold, resume, resolve, reopen, close. An action that needs an entry (assignee, reason for waiting, resolution and code, reason for reopening) opens a form in `src/incidentActions.tsx`; the app only checks that the entry is there. Roles, perimeters and the rules of the practice stay in the API: closing is offered to manager and admin roles, and the API still refuses it outside their perimeters; a refusal (HTTP 400 or 403) is shown under the form with the API's message.

Declaring a major incident, and taking the mark back, are offered to manager and admin roles on an open incident (Tafarina rule INC-13). Both ask for a confirmation that says what they imply (`majorNotice`): a major incident is P1, its owner is a person, a manager of its perimeter, and it is resolved only once linked to a problem; an incident assigned to a group is refused until it is assigned to a manager. Only `isMajor` changes: the API sets the priority and keeps the status.

Assigning to someone else searches the directory of the organisation (`GET /api/directory/search`, two characters at least; the API answers HTTP 503 with its message when the directory is unreachable). A move to another group asks for its reason, which the API requires and keeps in the history (Tafarina rule INC-17); without a new reason, the one already on the incident is sent unchanged.

An edit sends only the fields the user changed since the form was opened (`editChanges`), over the incident as it is read just before the write: a field changed meanwhile by someone else is not put back, and a form saved without a change sends nothing. Choosing a catalogue service lets the API copy its name; a service label that is not in the catalogue stays until a service is chosen. "Edit" is offered on open and resolved incidents, and on closed ones to manager and admin roles (`canEdit`): Tafarina lets only a manager change a closed record (rule SOC-15), and checks the perimeter again. An edit never changes the major mark: the actions of the incident do. A manager may declare an incident major when reporting it (`offerMajor` of the form; the API checks the role).

The affected user of an incident (Tafarina rule INC-05) is a person found in the directory (`src/directorySearch.tsx`, shared with the assignment, here without the groups); the API tells them when the incident is resolved. When editing, the affected user is written only when the user changed it.

A new incident is the same body as an update (`createOf`), with status, owner and resolution left empty: the API sets the reference, the status, the priority and the due times.

Comments are added through `POST /api/comments`, public by default; the work-note choice appears only when the API said the account may write them (`canWriteNotes`). A comment shows "Remove" to its author (account compared without case) and to an admin (`canRemoveComment`); the removal is confirmed, then `DELETE /api/comments/{id}`, and the API decides. `src/commentItem.tsx` shows a comment on every record.

## Organisation

`src/organisation.ts` loads `GET /api/organisation` once per launch, before sign-in (the route needs no session), and keeps the result for the screens: name, short name, sign-in message, support contact, logo hashes and time zone. The logo is read from `GET /api/organisation/logo` with its hash in the query, so the cached image is kept until the logo changes; the version made for the theme of the launch comes first (dark background on the dark theme), then the other. Without any setting, or on a Tafarina version without the route (HTTP 404), the screens are exactly the Tafarina ones; an unreachable server is retried at the next screen.

Times: every time the app shows goes through `src/time.ts`, in the organisation's time zone (`timeZone`), followed by the offset when the device is elsewhere at that instant ("7 Dec 2026, 09:12 UTC+1"); calendar dates (a day without a time) are never converted (Tafarina rules ORG-11 and ORG-13). A zone that the device does not know, or a Tafarina version without the route, leaves the device's time, without offset. The incident screen names the zone under its times.

## Session and Security

The server is the one built in (`EXPO_PUBLIC_API_URL`, `BUILT_API_URL`) until the user chooses another on the sign-in screen (`src/serverChooser.tsx`). `serverOf` in `src/servers.ts` writes a typed address as the app uses it (https assumed, no credentials, no query, `/api` removed: the client adds it); the new server is tried (`GET /api/organisation`) and kept only when a Tafarina API answers there. The choice and the last five servers are kept in the secure store (`src/serverStore.ts`) and read by the entry route before anything else; `currentServer()` gives the address to every call. A server is changed signed out, since a session belongs to its server; the account screen says so.

`src/connectionTest.tsx` tests the connection from the sign-in screen and the account screen (`diagnose` in `src/diagnostics.ts`): the server answers as a Tafarina API (`GET /api/organisation`, readable without a session; an older Tafarina without the route answers 404, which still proves the server is reached) and how fast, then the stored session is checked (`GET /api/auth/me`) when there is one. It shows the address and the results, never the token.

The system keeps a picture of the screen for the app switcher as an app leaves the front (on iOS as soon as it becomes inactive). `app/_layout.tsx` listens to `AppState` and covers every screen with the brand mark whenever the app is not active (`coversScreen` in `src/privacy.ts`), so no incident, request or comment shows there; the cover is hidden from screen readers and lets no touch through.

The session token of Tafarina is a JWT that carries its expiry (`exp`, 8 hours after sign-in by default). `src/sessionExpiry.ts` reads it from the stored token, without asking the API: in the last 30 minutes, the home screen says when the session ends and offers "Sign in again" (sign-out, then a new session of full length); the account screen shows the end of the session. A token that is not a JWT shows nothing, and an expired session still returns to sign-in from every screen.

`src/session.ts` wraps Expo SecureStore with read, write, and delete operations for a token. The application does not store the JWT in AsyncStorage. The parent server remains responsible for validating session status and permissions.

Use HTTPS for shared and production environments. `localhost` is only suitable for a server reachable from the development environment; a physical device must use a LAN address or a valid host name.

## Theme and Identity

- `src/palette.ts` holds the two palettes, dark (the Tafarina tokens) and light (the same accents, darkened where needed), with the same tokens; its tests check a contrast of 4.5:1 at least for text on its backgrounds, badges and primary buttons, in both.
- `src/theme.ts` chooses the palette once, when the app starts: the preference kept in the secure store (read at once), or the system's appearance (`Appearance`, with `userInterfaceStyle: automatic` in `app.json`). Every style is built from it, so a new choice on the account screen, or a change of the system's appearance, applies at the next launch; the status bar and the organisation's logo follow the theme. It also holds the radii and typography references.
- `src/ui.tsx` holds the components shared by the screens: badge (priority, SLA state) and filter chip.
- `src/brandMark.tsx` draws the vector emblem with `react-native-svg`.
- `assets/tafarina-mark.svg` is the brand icon displayed in the README. It is not currently configured as a native Expo icon.

The theme references Geologica and IBM Plex, but native font files are not included; compatible system fallback fonts should be provided.

## Configuration and Running

Expo configuration is in `app.json`, scripts and dependencies are in `package.json` (locked by `package-lock.json`), and TypeScript paths are in `tsconfig.json`. Dependency versions follow the Expo SDK 58 template; `npm run doctor` reports any drift. See the README for the quick start and `.env.example` for the local environment variable.

```bash
cp .env.example .env
npm ci
npm run check
npm run start
```

## Tests

`npm run test` runs `tests/*.test.mjs` with the Node.js test runner, without any added package: Node.js 22.18+ runs TypeScript files whose types can simply be erased. The tested modules (`src/http.ts`, `src/time.ts`, `src/labels.ts`) therefore have no React Native or Expo import and stay free of `enum` and parameter properties. The HTTP layer is tested with a replaced `fetch`. Screens are not tested yet.

`npm run test:screens` runs `tests/screens/*.test.tsx` with Jest and the `jest-expo` preset: the screens that report an incident, show an incident with its actions and comments, and submit a service request are rendered for real, with the API client, the stored session and the router replaced. `npm run check` runs both.

The CI (`.github/workflows/ci.yml`) runs `npm ci` and `npm run check` (types, unit tests, dependencies, web export) on every push to `main` and every pull request, with `doctor` offline (`EXPO_OFFLINE=1`, checked against the installed SDK; `.github/workflows/expo-updates.yml` checks online for newer patch versions every Monday), with the DCO, workflow (actionlint, zizmor), dependency review and hygiene (`scripts/check-hygiene.py`) checks; `.github/workflows/codeql.yml` runs CodeQL, and `.github/workflows/comments.yml` removes automatic footers from the maintainer's published texts (`scripts/remove-footer.py`: issues, comments, pull request descriptions and reviews, when published or edited, and every morning for the last three days; texts of other authors stay as they are). These are the checks that `main` requires, as in the parent repository. Four of them are shared with Tafarina, which keeps its own copy in French: hygiene, footer removal, DCO and workflow analysis. Each copy carries a marker `CTL-<n> (<name>), version <v>`; a change is carried over to the other repository, and the version is raised on both sides.

## Current Limitations

The application does not support attachments or offline operation yet. It keeps to the existing Tafarina API (decision of 2026-12-12): push notifications and automatic token renewal, which would need a change of the API, are out of scope. Component and end-to-end tests and a store publication process are not yet included. The search reaches what the API searches: the reference and the title.

The web target only checks that the app bundles: Expo SecureStore has no web implementation, so sign-in is not available in a browser. Native app icons and splash screens are not configured yet.
