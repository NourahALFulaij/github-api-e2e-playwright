// @ts-check
const { test, expect } = require('@playwright/test');
const { GitHubClient } = require('../src/api/GitHubClient');
const { RepoPage } = require('../src/pages/RepoPage');
const { IssuePage } = require('../src/pages/IssuePage');
const { requireToken, uniqueName, attachResponse } = require('../src/utils/helpers');

/**
 * End-to-end workflow:
 *   create repo -> create issue -> create & add label -> close issue -> delete repo
 * Every API action is verified twice: by reading it back through the API, and on github.com.
 *
 * Tests run in 'serial' mode because each step depends on the previous one.
 * If one step fails, the remaining steps are skipped (no point labelling an issue that
 * was never created), and afterAll still deletes the repo.
 */
test.describe.configure({ mode: 'serial' });

test.describe('GitHub workflow: repo → issue → label → cleanup', () => {
  /** @type {GitHubClient} */ let api;
  let owner;
  let repoDeleted = false;

  const data = {
    repo: uniqueName('e2e-playwright'),
    repoDescription: 'Temporary repo created by an automated E2E test',
    issueTitle: `E2E issue ${Date.now()}`,
    issueBody: 'Issue created by Playwright through the GitHub REST API.',
    label: { name: 'e2e-automation', color: '0e8a16', description: 'Added by automated test' },
    issueNumber: 0,
  };

  test.beforeAll(async () => {
    api = await GitHubClient.create(requireToken());
    const res = await api.getAuthenticatedUser();
    expect(res.status(), 'token should be valid').toBe(200);
    owner = (await res.json()).login;
  });

  // Safety net: runs even if a test fails, so we never leave junk repos in the account.
  test.afterAll(async () => {
    if (!repoDeleted && owner) {
      await api.deleteRepo(owner, data.repo);
    }
    await api?.dispose();
  });

  test('1. Create a public repository', async ({ page }, testInfo) => {
    await test.step('API: POST /user/repos returns 201', async () => {
      const res = await api.createRepo({
        name: data.repo,
        description: data.repoDescription,
        private: false, // public so the GUI can be checked without logging in (see README)
        auto_init: true,
      });
      const body = await attachResponse(testInfo, 'create repo response', res);
      expect(res.status()).toBe(201);
      expect(body).toMatchObject({
        name: data.repo,
        full_name: `${owner}/${data.repo}`,
        description: data.repoDescription,
        private: false,
        owner: { login: owner },
      });
      expect(body.html_url).toBe(`https://github.com/${owner}/${data.repo}`);
    });

    await test.step('API: GET /repos/{owner}/{repo} reads it back', async () => {
      const res = await api.getRepo(owner, data.repo);
      expect(res.status()).toBe(200);
      expect((await res.json()).name).toBe(data.repo);
    });

    await test.step('GUI: repo page is live on github.com', async () => {
      await new RepoPage(page).expectRepoVisible(owner, data.repo, data.repoDescription);
    });
  });

  test('2. Create an issue in the repository', async ({ page }, testInfo) => {
    await test.step('API: POST /repos/{owner}/{repo}/issues returns 201', async () => {
      const res = await api.createIssue(owner, data.repo, { title: data.issueTitle, body: data.issueBody });
      const body = await attachResponse(testInfo, 'create issue response', res);
      expect(res.status()).toBe(201);
      expect(body).toMatchObject({
        title: data.issueTitle,
        body: data.issueBody,
        state: 'open',
        labels: [],
        user: { login: owner },
      });
      expect(body.number).toBeGreaterThan(0);
      data.issueNumber = body.number;
    });

    await test.step('API: GET issue reads it back', async () => {
      const res = await api.getIssue(owner, data.repo, data.issueNumber);
      expect(res.status()).toBe(200);
      expect((await res.json()).title).toBe(data.issueTitle);
    });

    await test.step('GUI: issue page shows title and body', async () => {
      await new IssuePage(page).expectIssueVisible(owner, data.repo, data.issueNumber, data.issueTitle, data.issueBody);
    });
  });

  test('3. Update the issue by adding a label', async ({ page }, testInfo) => {
    await test.step('API: POST /repos/{owner}/{repo}/labels creates the label', async () => {
      const res = await api.createLabel(owner, data.repo, data.label);
      const body = await attachResponse(testInfo, 'create label response', res);
      expect(res.status()).toBe(201);
      expect(body).toMatchObject(data.label);
    });

    await test.step('API: POST .../issues/{n}/labels adds it to the issue', async () => {
      const res = await api.addLabelsToIssue(owner, data.repo, data.issueNumber, [data.label.name]);
      const body = await attachResponse(testInfo, 'add label response', res);
      expect(res.status()).toBe(200);
      expect(body.map((l) => l.name)).toContain(data.label.name);
    });

    await test.step('API: GET issue shows exactly one label', async () => {
      const res = await api.getIssue(owner, data.repo, data.issueNumber);
      const issue = await res.json();
      expect(issue.labels).toHaveLength(1);
      expect(issue.labels[0]).toMatchObject({ name: data.label.name, color: data.label.color });
    });

    await test.step('GUI: label appears on the issue and in the filtered issue list', async () => {
      const issuePage = new IssuePage(page);
      await issuePage.expectLabelOnIssue(owner, data.repo, data.issueNumber, data.label.name);
      await issuePage.expectIssueListedUnderLabel(owner, data.repo, data.label.name, data.issueTitle);
    });
  });

  test('4. Clean up: close the issue and delete the repository', async ({ page }, testInfo) => {
    // The REST API cannot delete an issue, so it is closed first, then removed with the repo.
    await test.step('API: PATCH issue state=closed', async () => {
      const res = await api.updateIssue(owner, data.repo, data.issueNumber, { state: 'closed' });
      const body = await attachResponse(testInfo, 'close issue response', res);
      expect(res.status()).toBe(200);
      expect(body.state).toBe('closed');
    });

    await test.step('GUI: issue shows as Closed', async () => {
      await new IssuePage(page).expectIssueClosed(owner, data.repo, data.issueTitle);
    });

    await test.step('API: DELETE /repos/{owner}/{repo} returns 204', async () => {
      const res = await api.deleteRepo(owner, data.repo);
      expect(res.status(), 'needs the delete_repo scope on the token').toBe(204);
      repoDeleted = true;
    });

    await test.step('API: GET repo now returns 404', async () => {
      await expect(async () => {
        const res = await api.getRepo(owner, data.repo);
        expect(res.status()).toBe(404);
      }).toPass({ timeout: 20_000 });
    });

    await test.step('GUI: repo page returns 404', async () => {
      await new RepoPage(page).expectRepoNotFound(owner, data.repo);
    });
  });
});
