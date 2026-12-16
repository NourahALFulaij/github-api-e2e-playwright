// @ts-check
const { expect } = require('@playwright/test');

/** Page objects for an issue page and the repo's issue list. */
class IssuePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  async open(owner, repo, number) {
    return this.page.goto(`/${owner}/${repo}/issues/${number}`);
  }

  /** Issue page <title> looks like: "<title> · Issue #<n> · owner/repo" */
  async expectIssueVisible(owner, repo, number, title, body) {
    await expect(async () => {
      const res = await this.open(owner, repo, number);
      expect(res?.status()).toBe(200);
      await expect(this.page).toHaveTitle(new RegExp(`Issue #${number}`), { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });

    await expect(this.page.getByRole('heading', { name: title }).filter({ visible: true }).first()).toBeVisible();
    if (body) await expect(this.page.getByText(body).filter({ visible: true }).first()).toBeVisible();
  }

  async expectLabelOnIssue(owner, repo, number, labelName) {
    await expect(async () => {
      await this.open(owner, repo, number);
      await expect(this.page.getByRole('link', { name: labelName }).filter({ visible: true }).first()).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
  }

  /** Cross-check from another angle: filtering the issue list by the label returns our issue. */
  async expectIssueListedUnderLabel(owner, repo, labelName, title) {
    await this.page.goto(`/${owner}/${repo}/issues?q=${encodeURIComponent(`is:issue label:"${labelName}"`)}`);
    await expect(this.page.getByRole('link', { name: title }).filter({ visible: true }).first()).toBeVisible();
  }

  /**
   * The "Closed" badge wording/markup on the issue page changes between GitHub UI versions
   * (e.g. "Closed", "Closed as completed"), so we check the state from the user's angle instead:
   * the issue must appear when the issue list is filtered by is:closed.
   */
  async expectIssueClosed(owner, repo, title) {
    const q = encodeURIComponent('is:issue is:closed');
    await expect(async () => {
      await this.page.goto(`/${owner}/${repo}/issues?q=${q}`);
      await expect(this.page.getByRole('link', { name: title }).filter({ visible: true }).first()).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
  }
}

module.exports = { IssuePage };
