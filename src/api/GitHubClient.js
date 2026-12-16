// @ts-check
const { request } = require('@playwright/test');

const API_URL = 'https://api.github.com';

/**
 * Thin wrapper around the GitHub REST API.
 * Each method returns the raw Playwright APIResponse so tests decide what to assert
 * (status code, body, headers). Keeping assertions out of this layer means the same
 * methods serve both positive and negative tests.
 */
class GitHubClient {
  /** @param {import('@playwright/test').APIRequestContext} ctx */
  constructor(ctx) {
    this.ctx = ctx;
  }

  /**
   * @param {string | undefined} token  pass a bad/empty token to build negative tests
   */
  static async create(token) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const ctx = await request.newContext({ baseURL: API_URL, extraHTTPHeaders: headers });
    return new GitHubClient(ctx);
  }

  // ---- user ----
  getAuthenticatedUser() {
    return this.ctx.get('/user');
  }

  // ---- repositories ----
  /** @param {{name: string, description?: string, private?: boolean, auto_init?: boolean}} data */
  createRepo(data) {
    return this.ctx.post('/user/repos', { data });
  }
  getRepo(owner, repo) {
    return this.ctx.get(`/repos/${owner}/${repo}`);
  }
  deleteRepo(owner, repo) {
    return this.ctx.delete(`/repos/${owner}/${repo}`);
  }

  // ---- issues ----
  /** @param {{title?: string, body?: string, labels?: string[]}} data */
  createIssue(owner, repo, data) {
    return this.ctx.post(`/repos/${owner}/${repo}/issues`, { data });
  }
  getIssue(owner, repo, number) {
    return this.ctx.get(`/repos/${owner}/${repo}/issues/${number}`);
  }
  /** @param {{title?: string, body?: string, state?: 'open'|'closed', labels?: string[]}} data */
  updateIssue(owner, repo, number, data) {
    return this.ctx.patch(`/repos/${owner}/${repo}/issues/${number}`, { data });
  }

  // ---- labels ----
  /** @param {{name: string, color: string, description?: string}} data */
  createLabel(owner, repo, data) {
    return this.ctx.post(`/repos/${owner}/${repo}/labels`, { data });
  }
  addLabelsToIssue(owner, repo, number, labels) {
    return this.ctx.post(`/repos/${owner}/${repo}/issues/${number}/labels`, { data: { labels } });
  }
  listIssueLabels(owner, repo, number) {
    return this.ctx.get(`/repos/${owner}/${repo}/issues/${number}/labels`);
  }

  dispose() {
    return this.ctx.dispose();
  }
}

module.exports = { GitHubClient };
