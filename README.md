# GitHub API E2E: Playwright (JavaScript) + Allure + GitHub Actions
**Live Allure report:** 
https://nourahalfulaij.github.io/github-api-e2e-playwright/

Automated end-to-end test of a realistic GitHub workflow:

**Create repository → create issue → create and add a label → clean up**

Each API action is checked in **two ways**:
1. **API:** the response status and body are asserted, then the resource is read back with a `GET`.
2. **GUI:** Playwright opens the live page on github.com and checks that the change is visible.

## Project structure

```
.github/workflows/e2e.yml          CI: runs on every push / pull request, builds Allure, publishes to Pages
playwright.config.js               one worker, serial run, Allure reporter, screenshots/traces
src/api/GitHubClient.js            API layer (one method per endpoint, returns the raw response)
src/pages/RepoPage.js              Page Object for the repo page
src/pages/IssuePage.js             Page Object for the issue page and issue list
src/utils/helpers.js               token check, unique names, Allure attachments
tests/github-workflow.e2e.spec.js  the main workflow (4 serial tests, API + GUI)
tests/github-api.negative.spec.js  negative and edge cases for the same endpoints
```

## Coverage

| Step | Endpoint | API checks | GUI checks |
|---|---|---|---|
| Auth | `GET /user` | 200, owner login | n/a |
| Create repo | `POST /user/repos` | 201, name/full_name/description/private/owner/html_url, read back with `GET /repos/{o}/{r}` | repo page 200, title, description, README |
| Create issue | `POST /repos/{o}/{r}/issues` | 201, title/body/state/labels/user, read back with `GET` | issue page title, heading, body |
| Add label | `POST /repos/{o}/{r}/labels`, `POST .../issues/{n}/labels` | 201/200, label name/color, issue has exactly one label | label shown on issue; issue appears in a label-filtered list |
| Cleanup | `PATCH .../issues/{n}` (close), `DELETE /repos/{o}/{r}` | 200 closed, 204 deleted, then `GET` returns 404 | issue shows "Closed"; repo page returns 404 |

**Negative cases:** invalid token (401), no token (401), duplicate repo name (422), issue without a title (422), issue in a missing repo (404), missing issue (404), invalid label colour (422), duplicate label (422), label on a missing issue (404), deleting a missing repo (404). There is also an edge case for a unicode/HTML title, which must be stored exactly as sent.

## Assumptions

- **The repo is public.** GitHub's web UI needs a real sign-in (password and 2FA) to show private repos. Automating that sign-in in CI is fragile and goes against good practice, so the test repo is public and the GUI is checked anonymously. Nothing sensitive is created, and the repo is deleted at the end.
- **Issues are closed, not deleted.** The REST API has no endpoint to delete an issue. The issue is closed (and that is checked), then removed along with the repository.
- **The label is created explicitly** with `POST /labels` before it is added, so that endpoint and its validation are covered as well.
- **The UI may lag behind the API.** GUI checks reload inside `expect(...).toPass()` instead of using fixed waits.
- **Selectors:** GitHub's CSS changes often, so assertions use stable signals: page title, URL, HTTP status, ARIA roles and visible text.
- **Cleanup is guaranteed.** `afterAll` deletes the repo even when a step fails. Repo names include the CI run id and a timestamp, so parallel runs (push + PR) never clash.
- **Pull requests from forks** don't receive repository secrets on GitHub, so the suite needs to run from branches of this repository.

## Setup

1. Create a **classic Personal Access Token** with the `repo` and `delete_repo` scopes.
2. In your repository, go to **Settings → Secrets and variables → Actions** and add a secret named **`GH_TOKEN`**.
3. Go to **Settings → Pages → Source** and select **GitHub Actions**.
4. Push. The workflow runs on every push and pull request.

### Run locally

```bash
npm ci
npx playwright install chromium
export GH_TOKEN=<your token>        # Windows PowerShell: $env:GH_TOKEN="<your token>"
npm test
npm run report:generate && npm run report:open   # Allure needs Java
```

## Reports

- **GitHub Pages:** published on every push to the default branch, at `https://<user>.github.io/<repo>/`.
- **Artifact:** `allure-report` is attached to every workflow run, including pull requests and failed runs.
- The report includes each step (`test.step`), the API responses as JSON attachments, and screenshots of every GUI check. Traces and video are kept for failed tests.

## Possible extensions

- Keep Allure history between runs (trend charts) by storing `history/` on a `gh-pages` branch.
- Validate API responses against JSON schemas.
- Add a GraphQL `deleteIssue` mutation for full issue cleanup.
- Run the GUI checks in Firefox and WebKit as well.

## External resources used

- GitHub REST API docs: https://docs.github.com/en/rest (endpoints, status codes, required token scopes)
- Playwright docs: https://playwright.dev/docs/api-testing (API testing, `toPass` retries)
- allure-playwright: https://allurereport.org/docs/playwright/
- GitHub Actions Pages deployment: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- **AI assistant (Claude):** Used to speed up writing the JavaScript code, since my automation background is in Java and Python. I reviewed the coverage and assumptions, ran the suite locally, debugged two GUI failures (a hidden duplicate element and a changed "Closed" label), and set up the CI pipeline, secrets and GitHub Pages myself.
