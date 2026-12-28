# Contributing

Thank you for contributing to Tafarina Mobile. For major changes, open an issue first. Changes to the API itself belong to the [parent project](https://github.com/tafarina-project/tafarina).

## Local Environment

1. Install Node.js 22.13+, 24.3+ or 26+ (the CI uses 26) and npm.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` for your Tafarina instance.
3. Install the locked dependencies with `npm ci`.
4. Start the application with `npm run start`.

## Before Submitting

Run the same checks as the CI (type-check, unit tests, Expo dependency check, web export):

```bash
npm run check
```

The unit tests (`npm run test`, `tests/*.test.mjs`) use the Node.js test runner, without any added package: Node.js 22.18+ runs the TypeScript modules they import as they are. A module they import has no React Native or Expo import, and only type syntax that can be erased (no `enum`, no parameter property). Add a test with any change to `src/http.ts`, `src/time.ts`, `src/labels.ts`, `src/incidentUpdate.ts`, `src/requestUpdate.ts`, `src/practices.ts`, `src/dashboard.ts`, `src/history.ts`, `src/links.ts`, `src/register.ts`, `src/notifications.ts`, `src/sessionExpiry.ts`, `src/search.ts`, `src/problemUpdate.ts`, `src/changeUpdate.ts`, `src/indicators.ts`, `src/privacy.ts`, `src/diagnostics.ts`, `src/servers.ts`, `src/filterMemory.ts`, `src/layout.ts`, `src/recent.ts`, `src/foreground.ts`, `src/work.ts` or `src/ownerLink.ts`.

The screen tests (`npm run test:screens`, `tests/screens/*.test.tsx`) render a screen with `jest-expo` and `@testing-library/react-native`, and replace only what leaves the device: the API client (`src/api`), the stored session and the router. They check what a user sees and what is sent: a refusal shown under the form, the choices offered to a role, the body given to the API. A rule that lives in a module without a screen still belongs in a unit test.

Add or upgrade Expo-managed packages with `npx expo install <package>` rather than `npm install`, so versions stay aligned with the SDK, and commit the updated `package-lock.json`.

Run locally, `npm run check` also reports newer Expo patch versions, which the CI ignores (it runs `doctor` offline, `EXPO_OFFLINE=1`). Updating them belongs in a pull request of its own, usually after a red run of the weekly **Expo updates** workflow.

Open a pull request from a branch: `main` is protected and only accepts pull requests whose required checks are green (type-check and build, DCO, workflows, dependency review, hygiene, CodeQL without high alerts), merged with a linear history. Describe the observed and expected behavior. For interface changes, add iOS or Android screenshots when possible. Never attach tokens or secrets; report vulnerabilities as described in the [security policy](SECURITY.md).

## Developer Certificate of Origin (DCO)

Every commit carries the line `Signed-off-by: Your Name <address>`, added by `git commit -s`, at the address of the commit author. With this sign-off, you certify that you have the right to submit your contribution under the project license, according to the [Developer Certificate of Origin 1.1](https://developercertificate.org/). You keep your rights; no copyright assignment is requested. The parent project follows the same rule.

Forgot it on the last commit: `git commit --amend -s --no-edit`, then `git push --force-with-lease` on your branch. To sign every commit of the branch afterwards: `git rebase --signoff main`. The **DCO** job of the CI blocks the merge of an unsigned commit. `Signed-off-by` is the only trailer allowed in the project's own commits: the **Hygiene** job refuses any other (co-author, session link...). A pull request from a fork keeps its own trailers, co-author lines included: they are noted, not refused.

## Project Conventions

- Keep Expo Router routes in `app/`.
- Reuse the API client from `src/api.ts` instead of calling `fetch` directly from a screen.
- Access the token through `src/session.ts`; do not place it in AsyncStorage or logs.
- Branch on `ApiError.status`, never on error message text.
- Use the centralized colors, radii, and fonts from `src/theme.ts`, never a colour written in a screen: the interface has a light and a dark theme (`src/palette.ts`), and a new token goes in both palettes, with the contrast its tests check.
- Keep user-facing messages consistent with the English interface.
- Document network flow, session, or configuration changes in `docs/ARCHITECTURE.md` and the README when needed.

## License

By contributing, you agree that your contributions will be distributed under the AGPL-3.0-or-later license for this project.
