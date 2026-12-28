<p align="center">
  <img src="./assets/tafarina-mark.svg" alt="Tafarina Mobile" width="112" height="112" />
</p>

# Tafarina Mobile

<p align="center"><strong>IT service, everywhere.</strong></p>

<p align="center">
  Mobile iOS and Android application for <a href="https://github.com/tafarina-project/tafarina">Tafarina</a>, the open, on-premises ITIL platform for IT teams.
</p>

<p align="center">
  <a href="https://github.com/tafarina-project/tafarina-mobile/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/tafarina-project/tafarina-mobile/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: AGPL-3.0-or-later" src="https://img.shields.io/badge/license-AGPL--3.0--or--later-blue.svg"></a>
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-4630EB.svg">
  <img alt="React Native 0.88" src="https://img.shields.io/badge/React%20Native-0.88-61DAFB.svg">
  <img alt="TypeScript 6.0" src="https://img.shields.io/badge/TypeScript-6.0-3178C6.svg">
</p>

<p align="center">
  <a href="https://github.com/tafarina-project/tafarina">Parent project</a> ·
  <a href="https://github.com/tafarina-project/tafarina/blob/main/docs/reference/produit.md">Product (FR)</a> ·
  <a href="docs/ARCHITECTURE.md">Mobile architecture</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="docs/SECURITY.md">Security</a>
</p>

## About

Tafarina Mobile is an Expo client for finding, reading and handling incidents from a Tafarina account. The parent project API remains the authority for sessions, roles, business rules, and data.

## Features

- Sign in with an Active Directory account through `POST /api/auth/login`.
- Store the session token with Expo SecureStore; cover the screen when the app leaves the front, so that the app switcher shows no data.
- Restore the session at launch (`GET /api/auth/me`) and sign out (`POST /api/auth/logout`); warn on the home screen in the last 30 minutes of the session, read from its token, with "Sign in again".
- See at a glance, on the home screen, how many incidents are new, yours in progress or at risk of an SLA breach, how many requests wait for you, the problems to qualify and changes to authorise (managers) and your scheduled changes; each counter opens its filtered list.
- See "My work", the lists of the web console (`GET /api/console`): what is assigned or due to the user and, for a manager, the steering lists; each record opens.
- Read the indicators of Tafarina for the last 30 days (`GET /api/reports/dashboard/overview`): health score and what lowers it, key figures, daily volume, open work by priority.
- Browse the incident register through `GET /api/incidents`, one page at a time: search by reference or title, views that combine (mine, major, SLA at risk), a person or a team it is assigned to, status filter and order (newest first, priority, status), all applied by the API and kept for the next session on the same server; take an open incident from the list without opening it. Sorting needs Tafarina v1.2.0 or later; v1.1.1 keeps newest first, and the app then says so.
- Read an incident (`GET /api/incidents/{id}`): state, SLA, assignment, classification, times, resolution, and its comments (`GET /api/comments`), work notes included when the account may read them.
- Report an incident (`POST /api/incidents`): title, description, impact, urgency, the affected user when it is someone else, and the service, category, channel and perimeter that the organisation offers; a manager may declare it major at once.
- Edit an open or resolved incident, and a closed one as a manager: title, description, impact, urgency, service, category, channel, security mark; only the changed fields are sent over the incident as it is now.
- Act on an incident (`PUT /api/incidents/{id}`): take it, assign it to a person or a group found in the directory (`GET /api/directory/search`), start, put on hold with a reason, resume, resolve with a resolution and its code, reopen with a reason, close; declare it major or take the mark back (managers), after a confirmation that says what it implies. The API decides whether the account may; its refusal is shown.
- Add a comment (`POST /api/comments`): public, or a work note when the account may write them. Remove one's own comment, after a confirmation (`DELETE /api/comments/{id}`; an admin removes any).
- Read service requests, problems and changes: register with search, "mine", status filter and order (requests by due date, problems by priority, all by status), record and comments.
- Submit a service request (`POST /api/requests`): a model of the request catalogue, or a need it does not list; for oneself, or for someone found in the directory.
- Handle a service request (`PUT /api/requests/{id}`): approve or reject with a reason (managers), take it and start, mark as fulfilled, contest with a reason or confirm closure (requester), cancel. Its tasks: start, done, cancel, reopen, add one, give one to a person or a group. Requalify it as an incident or a change (`POST /api/requests/{id}/requalify`). Its satisfaction survey, for the requester, once it is closed. Problems: a manager takes one, starts its analysis, records the known error and its workaround, resolves it with the root cause, closes it with its code, reopens it (`PUT /api/problems/{id}`). Changes: assess with the implementation and back-out plans, authorise or reject (managers), schedule with times typed in the organisation's zone, start the implementation, close with the outcome and, when due, the post-implementation review (`PUT /api/changes/{id}`).
- Read the history of an incident, a request, a problem or a change (`GET /api/audit`): who changed what, when.
- See what a record is linked to (`GET /api/links`): the parent and the child incidents of an outage (`GET /api/incidents/{id}/family`), and the incidents, problems, changes, requests and other records linked to it; an incident, a request, a problem or a change opens from there. Link a record by its reference (`POST /api/links`), remove a link (`DELETE /api/links/{id}`), attach an open incident to a parent or detach it (`PUT /api/incidents/{id}/parent`); link from the similar cases Tafarina suggests for an incident, a problem or an article (`GET /api/search/similar`).
- Read the knowledge articles (`/api/knowledge`): register and article, opened also from a link or a search.
- Read the configuration items (`/api/configuration-items`) and the services (`/api/services`): register and record (type, environment, criticality, owners, technical details, RTO and RPO, dates, service hours), opened also from a link.
- Pin records ("☆ Pin") and find them again with those viewed lately, on the "Pinned and recent" screen; kept on the device, per server.
- Search: a reference opens its record (`GET /api/links/resolve`); words search the published articles, known errors, resolved problems and incidents (`GET /api/search`); a person or a team of the directory opens the incidents assigned to them, as the owner of an incident does.
- Read the notifications Tafarina keeps for the user (`GET /api/notifications`), with the unread count on the home screen; open the related record, mark one or all as read.
- Change the Tafarina server on the sign-in screen (typed, or one used before); the new address is tried first, and kept on the device in the secure store.
- Test the connection from the sign-in and account screens: whether the server answers as a Tafarina API and how fast, and whether the session is valid; nothing sensitive is shown.
- See the account, its role, its role on each perimeter (`GET /api/perimeters`), the server and the version of the app; sign out from there.
- Light and dark themes, following the system or chosen on the account screen.
- Fit tablets and landscape: every screen keeps a readable width, centred; more counters on a row; the app follows the orientation of the device.
- Read the data again when the app comes back to the front after 30 seconds away (a call, another app); registers say when they were last updated.
- Show every time in the organisation's time zone, with the offset when the device is elsewhere.
- Show the organisation's identity (logo, name, sign-in message, support contact) from `GET /api/organisation`, read before sign-in; unchanged when none is set or on Tafarina v1.1.1, which does not have it (v1.2.0 does).
- Send the `Authorization: Bearer` and `X-Tafarina: 1` headers with API calls.

## Compatibility

| Tafarina | Status | Checked |
|---|---|---|
| [v1.2.0](https://github.com/tafarina-project/tafarina/releases/tag/v1.2.0) | Compatible | 2026-12-18 |
| [v1.1.1](https://github.com/tafarina-project/tafarina/releases/tag/v1.1.1) | Compatible | 2026-12-12 |
| [English edition](https://github.com/tafarina-project/tafarina/tree/pub/en) (`pub/en`, images `edge-en`) | Supported: its English values are recognised (unit tests); not yet run against a live stack | 2026-12-13 |

Checked against the parent project's demo stack (`docker-compose.demo.yml`) running the published `v1.1.1` images, by running this app's API client (`src/api.ts`) with Node.js for the three demo accounts (`demo.admin`, `demo.manager`, `demo.user`): sign-in with `returnToken`, session restore through `GET /api/auth/me`, the incident list and the fields the app reads, sign-out, and a wrong password (HTTP 401). Both addresses were checked: the web interface (nginx), recommended outside a development network, and the API port 8080.

Checked again on 2026-12-12, through the API port, for the register and the incident screen: pages and totals (`page`, `size`, `X-Total-Count`), search, the four views, the status filter, an incident and its comments, an unknown incident (HTTP 404) and a rejected token (HTTP 401), for the three accounts (the actions on an incident were checked against `main` only, reporting, editing, assigning, the other practices, request submission and handling, tasks and satisfaction against a `main` of 2026-12-09); every closed value of the demo data has its English label. v1.1.1 has no `GET /api/organisation`: times are then shown in the device's time zone. The screens were run in a browser against the parent project's `main` (web export with a session kept in the browser, for that check only), not on a device.

v1.2.0 was checked on 2026-12-18 against the parent project's demo stack from the `v1.2.0` tag, running the published `v1.2.0` images (database, directory, API and optional-features container; without the embeddings service and the web interface), through the API port, by running this app's API client (`src/api.ts` from `main`) with Node.js 24 for the three demo accounts: sign-in, session restore, the incident register with its pages and totals, the four views, search, the status filter and sorting, every field the app declares for an incident (38), an incident, its comments, family and links, an unknown incident (HTTP 404), the registers of requests, problems, changes, articles, configuration items and services with each sort the app offers, status transitions, the console, the dashboard, notifications, search, perimeters and the request catalogue, a comment added then removed, sign-out, a wrong password (HTTP 401), a rejected token (HTTP 401), and `GET /api/organisation` before sign-in: 111 checks, none failed. Not run on a device.

Signing out deletes the token from SecureStore, but Tafarina does not revoke tokens on the server: a token stays valid until it expires (`Jwt:ExpiryHours`, 8 hours by default), as the parent project's security reference states.

## Quick Start

**Requirements:** Node.js 22.13+, 24.3+ or 26+ (CI uses 26), npm, an accessible Tafarina instance, and Expo Go or an iOS/Android simulator.

```bash
git clone https://github.com/tafarina-project/tafarina-mobile.git
cd tafarina-mobile
cp .env.example .env
npm ci
npm run start
```

Set `EXPO_PUBLIC_API_URL` in `.env` to the URL of your Tafarina API. The default, `http://localhost:8080`, is the API port of the parent project's Docker Compose stack. On a physical device, use an IP address or host name reachable from the device, and HTTPS outside a development network.

To start a platform directly:

```bash
npm run ios
npm run android
```

The web target (`npm run web`, `npm run build`) only proves that the app bundles: Expo SecureStore has no web implementation, so sign-in works on iOS and Android only.

## Scripts

| Command | Description |
|---|---|
| `npm run start` | Starts Expo and displays launch options. |
| `npm run ios` | Starts Expo with the iOS simulator. |
| `npm run android` | Starts Expo with the Android emulator. |
| `npm run web` | Starts Expo for the web (bundling check, no sign-in). |
| `npm run typecheck` | Checks TypeScript types without generating files. |
| `npm run doctor` | Checks that dependencies match the Expo SDK (`expo install --check`). |
| `npm run test` | Runs the unit tests in `tests/` with the Node.js test runner (Node.js 22.18+). |
| `npm run test:screens` | Runs the screen tests in `tests/screens/` with Jest (`jest-expo`): the screens are rendered, the API client and the router are replaced. |
| `npm run build` | Exports the web bundle to `dist/`. |
| `npm run check` | Runs `typecheck`, `test`, `doctor`, and `build`, as the CI does. |

The CI runs `doctor` offline (`EXPO_OFFLINE=1`): it checks the packages against the installed Expo SDK, so a new Expo patch release never fails a pull request. The weekly **Expo updates** workflow runs it online and turns red when newer patch versions are available; update them with `npx expo install --fix`.

## Organization

```text
app/                 Expo Router routes: entry, login, home (incident register), account, incident, new and edited incident, other practices (register, record), new request, and layout
src/                 API client, secure session, times, labels, shared components, brand mark, and theme
tests/               Unit tests of the modules that run without a device (HTTP layer, times, labels, incident and request updates, practices, counters, history, links, register views, notifications, session expiry, search, problem and change updates, indicators)
assets/              Brand resources (SVG emblem shown in this README)
docs/                Architecture, contribution guide, security policy, and roadmap
.github/workflows/   CI (build, DCO, workflows, dependency review, hygiene), CodeQL, comments
scripts/             Hygiene check and footer removal used by the workflows
.env.example         Example local configuration
app.json             Expo configuration and native identifiers
```

## Visual Identity

The application has a dark theme, the Tafarina palette, and a light one with the same accents, darkened where needed to keep text readable (contrast of 4.5:1 at least, checked by the tests). It follows the system's appearance, or the one chosen on the account screen, from the next launch. The palettes are in [`src/palette.ts`](src/palette.ts), the choice in [`src/theme.ts`](src/theme.ts). The mobile emblem is drawn in SVG in [`src/brandMark.tsx`](src/brandMark.tsx).

## Project Status

This version reads and handles incidents and service requests, and moves problems and changes through their statuses. Attachments, local alerts on the device, offline mode, component and end-to-end tests, and store publication remain to be implemented; the app keeps to the existing Tafarina API, so what would need a change of it (push notifications, token renewal...) is out of scope. See the [roadmap](docs/ROADMAP.md).

## Contributing and Security

Read the [contribution guide](docs/CONTRIBUTING.md): every commit is signed off (`git commit -s`, DCO) and reaches `main` through a pull request with green checks. Report vulnerabilities privately as described in the [security policy](docs/SECURITY.md), never in a public issue.

## License

AGPL-3.0-or-later, like the [parent project](https://github.com/tafarina-project/tafarina). See [`LICENSE`](LICENSE).
