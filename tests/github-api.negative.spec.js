// @ts-check
const { test, expect } = require('@playwright/test');
const { GitHubClient } = require('../src/api/GitHubClient');
const { requireToken, uniqueName, attachResponse } = require('../src/utils/helpers');

/**
 * Negative and edge cases for the same endpoints used in the workflow.
 * A QA view of "does each endpoint work as expected" includes how it fails.
 * One repo is shared by these tests and deleted in afterAll.
 */
test.describe('GitHub API: negative & edge cases', () => {
  /** @type {GitHubClient} */ let api;
  let owner;
  const repo = uniqueName('e2e-negative');

  test.beforeAll(async () => {
    api = await GitHubClient.create(requireToken());
    owner = (await (await api.getAuthenticatedUser()).json()).login;
    const res = await api.createRepo({ name: repo, auto_init: true });
    expect(res.status()).toBe(201);
  });

  test.afterAll(async () => {
    if (owner) await api.deleteRepo(owner, repo);
    await api?.dispose();
  });

  test('invalid token is rejected with 401', async ({}, testInfo) => {
    const bad = await GitHubClient.create('invalid-token-123');
    const res = await bad.createRepo({ name: uniqueName('should-not-exist') });
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(401);
    await bad.dispose();
  });

  test('no token cannot create a repo (401)', async ({}, testInfo) => {
    const anon = await GitHubClient.create(undefined);
    const res = await anon.createRepo({ name: uniqueName('should-not-exist') });
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(401);
    await anon.dispose();
  });

  test('creating a repo with a duplicate name fails with 422', async ({}, testInfo) => {
    const res = await api.createRepo({ name: repo });
    const body = await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(422);
    expect(JSON.stringify(body.errors)).toContain('name already exists');
  });

  test('creating an issue without a title fails with 422', async ({}, testInfo) => {
    const res = await api.createIssue(owner, repo, { body: 'no title' });
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(422);
  });

  test('creating an issue in a non-existent repo returns 404', async ({}, testInfo) => {
    const res = await api.createIssue(owner, uniqueName('does-not-exist'), { title: 'x' });
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(404);
  });

  test('getting a non-existent issue returns 404', async ({}, testInfo) => {
    const res = await api.getIssue(owner, repo, 999999);
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(404);
  });

  test('creating a label with an invalid color fails with 422', async ({}, testInfo) => {
    const res = await api.createLabel(owner, repo, { name: 'bad-color', color: 'not-a-hex' });
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(422);
  });

  test('creating the same label twice fails with 422', async ({}, testInfo) => {
    const label = { name: 'dup-label', color: 'ededed' };
    expect((await api.createLabel(owner, repo, label)).status()).toBe(201);
    const res = await api.createLabel(owner, repo, label);
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(422);
  });

  test('adding a label to a non-existent issue returns 404', async ({}, testInfo) => {
    const res = await api.addLabelsToIssue(owner, repo, 999999, ['bug']);
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(404);
  });

  test('issue title with unicode/special characters is stored as sent', async ({}, testInfo) => {
    const title = 'اختبار <script>alert(1)</script> 🚀 & "quotes"';
    const res = await api.createIssue(owner, repo, { title });
    const body = await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(201);
    expect(body.title).toBe(title);
  });

  test('deleting a non-existent repo returns 404', async ({}, testInfo) => {
    const res = await api.deleteRepo(owner, uniqueName('does-not-exist'));
    await attachResponse(testInfo, 'response', res);
    expect(res.status()).toBe(404);
  });
});
