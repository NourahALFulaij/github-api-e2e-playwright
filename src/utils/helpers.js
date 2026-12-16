// @ts-check

/** Fail fast with a clear message instead of confusing 401s later. */
function requireToken() {
  const token = process.env.GH_TOKEN;
  if (!token) {
    throw new Error('GH_TOKEN is not set. Export a GitHub PAT with "repo" and "delete_repo" scopes.');
  }
  return token;
}

/** Unique per run so parallel CI runs (push + PR) never collide on the same repo name. */
function uniqueName(prefix) {
  const runId = process.env.GITHUB_RUN_ID || 'local';
  return `${prefix}-${runId}-${Date.now()}`;
}

/**
 * Attach request/response details to the report so a failing step can be
 * diagnosed from Allure alone, without re-running.
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {string} name
 * @param {import('@playwright/test').APIResponse} response
 */
async function attachResponse(testInfo, name, response) {
  let body;
  try {
    body = await response.json();
  } catch {
    body = await response.text();
  }
  await testInfo.attach(name, {
    body: JSON.stringify({ url: response.url(), status: response.status(), body }, null, 2),
    contentType: 'application/json',
  });
  return body;
}

module.exports = { requireToken, uniqueName, attachResponse };
