// @ts-check
const { expect } = require('@playwright/test');

/**
 * Page object for https://github.com/{owner}/{repo}
 *
 * Selector strategy: GitHub changes its CSS often, so assertions lean on stable signals
 * (page <title>, URL, HTTP status, visible text and ARIA roles) instead of class names.
 */
class RepoPage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  async open(owner, repo) {
    return this.page.goto(`/${owner}/${repo}`);
  }

  /**
   * GitHub's UI can lag a few seconds behind the API, so reload until the page shows
   * the expected state (toPass retries the whole block).
   */
  async expectRepoVisible(owner, repo, description) {
    await expect(async () => {
      const res = await this.open(owner, repo);
      expect(res?.status()).toBe(200);
      await expect(this.page).toHaveTitle(new RegExp(`${owner}/${repo}`), { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });

    if (description) {
      await expect(this.page.getByText(description).filter({ visible: true }).first()).toBeVisible();
    }
    // README created by auto_init=true
    await expect(this.page.getByText('README').filter({ visible: true }).first()).toBeVisible();
  }

  async expectRepoNotFound(owner, repo) {
    await expect(async () => {
      const res = await this.open(owner, repo);
      expect(res?.status()).toBe(404);
    }).toPass({ timeout: 30_000 });
  }
}

module.exports = { RepoPage };
