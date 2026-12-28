# Roadmap — Tafarina Mobile

> iOS and Android mobile application for [Tafarina](https://github.com/tafarina-project/tafarina), built with Expo, React Native, and TypeScript.  
> Current state: Active Directory authentication, secure session storage; incidents and service requests handled; problems and changes read and linked.

## Scope: the Existing API

The app keeps to the Tafarina API as it is (decision of the maintainer, 2026-12-12): no route is added or changed for it. Every entry below can be built on the routes Tafarina already has; what would need a new or changed route is listed under [Out of Scope](#out-of-scope) and is not planned.

## Current Status

The following features are already implemented:

- Active Directory sign-in through `POST /api/auth/login`.
- Session token storage with Expo SecureStore.
- A cover over every screen as soon as the app leaves the front (inactive or in the background): the picture the system keeps for the app switcher shows no data.
- Session restoration at launch, validated through `GET /api/auth/me`.
- Warning on the home screen in the last 30 minutes of the session, from the expiry its token carries (the `exp` claim of the JWT), with "Sign in again"; the end of the session on the account screen.
- Sign-out through `POST /api/auth/logout`.
- Incident register through `GET /api/incidents`, one page at a time (20 incidents, "Show more"): search by reference or title, views that combine (mine, major, SLA at risk; all), a person or a team of the directory it is assigned to (`owner`), status filter, order (newest first, priority, status); filters and order are applied by the API, kept while an incident is open, and kept for the next session on the same server (those of every register; the search text is not kept). An open incident that is not the user's can be taken from the list ("Take it", which starts a new one, or "Assign to me"), without opening it. A Tafarina that does not sort its register (v1.1.1) keeps newest first, and the app says so.
- Incident details through `GET /api/incidents/{id}`: description, status and SLA state, assignment, affected user, classification, times and due times, resolution.
- Comments of an incident through `GET /api/comments` and `POST /api/comments`: public comments, and work notes when the account may read and write them. One's own comment removed after a confirmation (`DELETE /api/comments/{id}`; any comment for an admin), on every record.
- Reporting an incident through `POST /api/incidents`: title, description, impact, urgency, security mark, and the choices of the organisation (services in service, active categories, channel; perimeter when the account has several); declared major at once by a manager. Reference, status, priority and due times come from the API.
- Editing an open or resolved incident, and a closed one for manager and admin roles (Tafarina rule SOC-15): title, description, impact, urgency, service, category, channel, security mark. Only the fields the user changed are written over the incident as it is at that moment; a service label that is not in the catalogue is kept.
- Assigning an incident to a person or a group found through `GET /api/directory/search`; a move to another group asks for its reason.
- Actions on an incident through `PUT /api/incidents/{id}`: take it (assign to oneself; a new incident starts), start, put on hold with its reason, resume, resolve with resolution and code, reopen with a reason, close; declare it major or take the mark back (manager and admin roles), after a confirmation. The app offers what the status graph of the API allows (`GET /api/incidents/transitions`); the API decides, and its refusal is shown.
- Service requests, problems and changes (`GET /api/requests`, `/api/problems`, `/api/changes`): register with search, "mine", status filter and order (newest first; requests by due date, problems by priority; all by status), one page at a time; record with its fields, times and comments.
- Handling a service request through `PUT /api/requests/{id}`: approve, reject with its reason, take it and start, mark as fulfilled, contest with a reason, confirm closure, cancel after a confirmation. Offered from the status graph of the API (`GET /api/requests/transitions`), the role and who the request belongs to; the API decides.
- History of an incident, a request, a problem or a change (`GET /api/audit`), read on request: field, old and new value, reason, time, author, and what made the change when it was not a person.
- Links of an incident, a request, a problem or a change (`GET /api/links`), in both directions, grouped by type; for an incident, its parent and its children first (`GET /api/incidents/{id}/family`). An incident, a request, a problem or a change opens from there; a record of a perimeter the user does not see shows as such.
- Linking a record by its reference (`POST /api/links`) and removing a link after a confirmation (`DELETE /api/links/{id}`); attaching an open incident to a parent, detaching it after a confirmation (`PUT /api/incidents/{id}/parent`). A major incident without a linked problem says it cannot be resolved so.
- Similar cases of an incident, a problem or an article (`GET /api/search/similar`: resolved incidents, known errors and resolved problems, published articles), those not linked yet, each opened or linked in one tap.
- Knowledge articles (`/api/knowledge`), read and linked: register with search, "mine", status and order; the article with its content, keywords, version, publication and next review (a calendar date, shown as entered).
- Configuration items (`/api/configuration-items`) and services (`/api/services`), read and linked: register with search, "mine", status and order; the record with its type, environment, criticality, owners, technical details, RTO and RPO, GDPR and NIS 2 marks, purchase, warranty and support dates (calendar dates, shown as entered), service hours; opened also from a link.
- Pinned and recent records: "☆ Pin" at the top of any record; the "Pinned and recent" screen lists the pinned records, then the ten last viewed, each opening its screen; kept in the secure store, per server, with titles cut to stay small.
- Search screen: a reference opens its record (`GET /api/links/resolve`); words search what Tafarina indexes for reuse (`GET /api/search`: published articles, known errors and resolved problems, resolved incidents); "People and teams" searches the directory, and choosing someone opens the incident register filtered on them, as "Their incidents ›" does from the owner of an incident.
- Notifications of Tafarina (`GET /api/notifications`), newest first, events in English when the app knows them; unread count on the home screen ("Inbox"); opening one marks it read and opens its record; "Mark all as read".
- Server chosen on the sign-in screen: the one built in (`EXPO_PUBLIC_API_URL`), one used before, or a typed address (`https` assumed, `/api` added by the app); a Tafarina API must answer there or nothing changes; an address in clear text to another machine is flagged; the choice and the last five servers are kept in the secure store and used at the next launch. Changing the server happens signed out: a session belongs to its server.
- Connection test, on the sign-in screen ("Cannot sign in? Test the connection") and the account screen: the server address, whether a Tafarina API answers (`GET /api/organisation`, without a session) and in how many milliseconds, whether the stored session is valid (`GET /api/auth/me`); no token or password shown.
- Account screen: name, account, role, the role on each perimeter (`GET /api/perimeters`), organisation, server address, time zone, version and licence of the app, sign-out.
- Counters at the top of the home screen: new incidents, mine in progress, SLA at risk, requests to approve, problems to qualify and changes to authorise (manager and admin roles), my requests to fulfil, my scheduled changes.
- "My work" (`GET /api/console?limit=5`): the lists of the web console, what is assigned or due to the user (assignments, incidents at SLA risk, corrective actions, follow-ups, configuration items to verify, restoration tests, durability checks, articles, projects, problems reported) and, for managers, the steering lists (major incidents, decisions to take, problems to qualify, overdue actions and requests, agreements expiring...); five rows and the total of each, every record the app shows opening.
- Indicators (`GET /api/reports/dashboard/overview`, the last 30 days): health score and what lowers it, open major incidents, rate resolved within SLA, changes this week, projects at risk, daily volume of incidents, requests and changes (bars, no chart package), open incidents and problems by priority. Each is the total of a register filtered by the API and opens that same filtered register.
- Submitting a service request (`POST /api/requests`): a model of the request catalogue (`GET /api/request-catalog`), with what it promises (approval, target time), or a need the catalogue does not list; for the user, or for a person found in the directory, who is told when it is approved, rejected or fulfilled. The API takes the requested item, the due time, the owner group and the tasks from the model.
- The affected user of an incident, when reporting or editing it: a person found in the directory.
- Tasks of a service request (`/api/requests/{id}/tasks`): open and total count, start, done, cancel, reopen while the request is not finished, add a task to an approved or running request, give an open task to a person or a group of the directory.
- Acting on a problem, for manager and admin roles (`PUT /api/problems/{id}`, offered from the status graph `GET /api/problems/transitions`): take it, start the analysis, record the known error with its workaround, resolve with the validated root cause, close with a code allowed from its status, reopen with a reason; the API checks the conditions (a reactive problem linked to an incident, corrective actions finished...) and its refusal is shown.
- Acting on a change (`PUT /api/changes/{id}`, from `GET /api/changes/transitions`): assess with the implementation and back-out plans, authorise or reject with a reason (manager and admin roles), schedule with the planned start and end typed in the organisation's time zone, start the implementation (actual start dated then), close with the outcome and, for an emergency or failed change, the post-implementation review (actual end dated then); the API checks the rules (a configuration item linked, not authorised by its requester, the advisory board, freeze windows...).
- Requalifying a submitted or approved request as an incident or a change, by its requester or a manager, with the reason (`POST /api/requests/{id}/requalify`, Tafarina rule REQ-12): the API creates the record, links it and cancels the request; the new record opens.
- Satisfaction survey of a closed request (`POST /api/requests/{id}/satisfaction`), for its requester or beneficiary: score from 1 to 5 and a comment.
- Times in the organisation's time zone (`timeZone` from `GET /api/organisation`), with the offset when the device is elsewhere.
- Light and dark themes (`src/palette.ts`, text contrast of 4.5:1 at least checked by the tests): the system's appearance at launch, or the one chosen on the account screen ("As the system", "Light", "Dark"), kept in the secure store and applied at the next launch; the status bar and the organisation's logo follow.
- Back to the front after 30 seconds away at least (a call, another app, a locked screen): the home screen reads its list, counters and notifications again, a register its list, a record itself; registers show when they were last updated ("updated 21:04", in the organisation's time zone).
- Tablets and landscape: the content of every screen keeps a readable width (760 points, 480 for the sign-in form), centred; three to five counters on a row by width; the app follows the orientation of the device (`orientation: default`).
- Network failures handled in one place: unreachable server, no answer within 20 seconds, answer that is not from a Tafarina API, HTTP errors with a readable message; an expired session returns to sign-in from every screen.
- Unit tests of the HTTP layer, times and labels, run by the CI.
- Organisation identity from `GET /api/organisation`, read before sign-in: logo, name, sign-in
  message and support contact on the login screen, short name in the header; nothing changes
  when the organisation sets none or on a Tafarina version without the route.
- `Authorization: Bearer` and `X-Tafarina: 1` API headers.
- Both editions of Tafarina: the French one (`main`) and the English one (`pub/en`), whose closed values (statuses, SLA states, impact...) are English. The edition of a server is read from its incident status graph (`GET /api/incidents/transitions`) before the first signed-in call; the app then compares, sends and filters with the server's values (`src/edition.ts`).
- Expo Router navigation with login and home screens.
- iOS and Android identifiers configured in `app.json`.
- iOS and Android targets through Expo; the web export is a bundling check only (no SecureStore on web).
- CI pipeline for type checks, Expo dependency alignment, and the web export.

## 1. Core Features

### Complete Incident Management
- Add, view, and remove authorized attachments (`/api/attachments`; adding and removing comments, editing resolved and closed incidents, declaring a major incident when reporting it or later, linking a problem, status changes and closing: done).

### Search and Filtering
- (Searching by reference or title, combining the views, filtering by status, a person or a team, ordering incidents by priority or status, requests by due date, problems by priority, keeping the filters and the order between sessions: done; newest first is the default order.)

### Incident Details

### Quick Actions
- Other actions from the register, without opening the incident (taking it from the register; ownership, status, reopening and closing from the incident screen: done).

### Dashboard
- The other tabs of the reporting (indicators, the lists of the console, counters of incidents, requests, problems and changes: done).

### Other ITIL Objects
- (Service requests: submitting, for oneself or someone else, approving, fulfilling, contesting, confirming, cancelling, tasks and their owners, requalifying, satisfaction: done.)
- Show a problem's analyses and corrective actions; the advisory board approvals and schedule conflicts of a change (reading problems and changes, moving both through their statuses: done).
- Respect Tafarina server workflows and business rules.

## 2. Authentication and Account

- Biometric unlock of the stored session using Face ID, Touch ID, or Android fingerprint.
- Block screenshots of sensitive screens (a native module; hiding the content in the background: done).
- (Password recovery and change, token refresh, session management across devices: [out of scope](#out-of-scope).)

## 3. Notifications

- Local notifications on the device from the notifications of Tafarina (reading them, with the unread count, opening the record, marking one or all as read: done), when the app reads it (in use, or refreshed in the background as the system allows).
- Deep links to the related record.
- Respect system permissions and user notification settings.
- (Push notifications and preferences by priority, team, category, or event type: [out of scope](#out-of-scope).)

## 4. Offline Mode

- Cache recently viewed incidents.
- Keep viewed incident details available offline.
- Clearly identify stale or obsolete data.
- Queue actions performed offline.
- Synchronize automatically when connectivity returns.
- Resolve conflicts between local and server data.
- Support pagination and caching for large datasets.
- Degraded mode with connection diagnostics.
- Cancel or resume an ongoing synchronization.

## 5. Search and Navigation

- Navigation tailored to frequently used screens.
- A page of a person or a team (the API has no such route; their incidents from the search screen and from the owner of an incident: done).

## 6. Mobile Quality

- Consistent loading, empty and error states on every new screen (done on the register and the incident: retry, clear filters, pull to refresh).
- Client-side form validation.
- Clear messages for insufficient permissions.
- Synchronization indicators for an offline mode (last-update time of the registers: done).
- VoiceOver, TalkBack, and screen-reader support.
- Sufficient touch targets and accessible contrast.
- A layout of its own for tablets, such as a list beside the record (a readable, centred width: done).
- Switch the theme without restarting the app (light and dark themes, following the system's appearance at launch or the choice of the account screen: done).
- Dynamic font sizes.
- Check safe areas and orientation on devices (orientation following the device, safe areas through `react-native-safe-area-context`: done).
- Check interruptions and background transitions on devices (reading the data again when back to the front, covering the screen in the background: done).

## 7. Collaboration

- Attach files from the gallery, filesystem, or camera.
- Preview supported file types.
- Secure attachment downloads.
- (Change and comment history, who modified a record: done. Mentions, controlled sharing, who viewed a record: [out of scope](#out-of-scope).)

## 8. Testing and Reliability

- Unit tests for session utilities and the screens' logic (HTTP layer, times, labels and incident updates: done).
- Unit tests for stores or services added to the application.
- React Native component tests.
- End-to-end tests on iOS.
- End-to-end tests on Android.
- Session restoration and expiration tests.
- Offline and synchronization tests.
- Authorization rule tests.
- Error and crash monitoring.
- Local logging with configurable detail levels.
- More diagnostics without sensitive data (the connection test: done).
- Add the component and end-to-end suites to the CI pipeline (unit tests: done).
- Expo EAS development and staging builds.

## 9. Administration and Operations

- Explicit support for local self-signed servers (a native setting; several servers, kept in the secure store: done).
- Language settings.
- Compatibility: test the app against each Tafarina release, then name it in the README (v1.1.1
  checked on 2026-12-11, v1.2.0 on 2026-12-18).
- Privacy settings.
- Build information (the version is on the account screen).
- App update handling.
- Log retention only as required for operations.

## 10. Store Publication

- Finalize app icons and launch screens.
- Verify iOS and Android screenshots.
- Produce store descriptions and user documentation.
- Configure publishing identifiers.
- Set up TestFlight distribution for iOS.
- Set up internal Android distribution.
- Review requested permissions.
- Prepare privacy disclosures.
- Configure OTA updates if applicable.
- Establish versioning, publishing, and rollback processes.

## 11. Security

- Audit SecureStore storage and cached data.
- Prevent accidental data exports.
- Verify certificates and safely handle connections.
- Protect deep links.
- Limit sensitive content in local notifications.
- Validate server responses.
- Avoid secrets in `EXPO_PUBLIC_*` variables.
- Sign-out clears the session on the device (done); token rotation and revocation on the server: [out of scope](#out-of-scope).
- Audit dependencies regularly.

## Out of Scope

These would need a new or changed route of the Tafarina API, which the app does not ask for (see [Scope](#scope-the-existing-api)):

- Editing a comment (the API adds and removes comments).
- Searching by requester or description (the API searches the reference and the title).
- Filtering by priority, category, or period; sorting incidents by due time.
- Password recovery and change.
- Token refresh, rotation and revocation; reauthentication without signing in again; session management across devices.
- Push notifications (the server would have to know the device) and notification preferences by priority, team, category, or event type.
- Mentions in comments; controlled sharing of a record; who viewed a record.

## Recommended Priorities

| Priority | Features | Rationale |
|---|---|---|
| P0 | Complete incident management | Provides the actions required for daily use. |
| P0 | Robust authentication and session handling | Ensures secure, reliable access. |
| P0 | Search, filters, and incident details | Enables efficient incident review. |
| P1 | In-app notifications and deep links | Keeps teams informed about critical changes. |
| P1 | Mobile quality, error states, and accessibility | Reduces errors and improves adoption. |
| P1 | Offline mode | Enables use on unstable networks. |
| P1 | Automated tests | Protects API and UI changes. |
| P2 | Advanced collaboration | Adds comments, mentions, and attachments. |
| P2 | Dashboard and SLA indicators | Provides an operational overview. |
| P2 | Publishing, monitoring, and diagnostics | Prepares the application for reliable operation. |

## Proposed Milestones

### Mobile MVP
- ~~Sign-in, session restoration, and sign-out.~~ Done.
- ~~Incident list, search, and details.~~ Done.
- ~~Status changes, assignment, and authorized comments.~~ Done.
- ~~Network error handling.~~ Done.
- Critical tests on iOS and Android.

### Collaborative Release
- In-app notifications, with local alerts on the device.
- Attachments.
- Favorites, persistent filters, and quick actions.
- Lightweight offline support with caching.

### Operational Release
- SLA dashboard.
- Offline synchronization with queued actions.
- Crash monitoring.
- Automated builds.
- Store publication preparation.

## Exit Criteria

Before a public release, the application should:

- support primary actions allowed by user roles;
- restore or terminate a session reliably;
- display network errors without misleading data;
- show the notifications Tafarina keeps for the user;
- be tested on iOS and Android;
- meet access, security, and privacy requirements;
- have a reproducible build and publishing process;
- document known risks and operational limitations.
