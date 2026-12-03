import assert from 'node:assert/strict';

export function validateDevelopmentPagesProject(value, expected = {}) {
  const project = value?.success === true ? value.result : null;
  assert.ok(project && project.name === (expected.name ?? 'heibon-mahjong-dev'));
  assert.equal(project.subdomain, expected.subdomain ?? 'heibon-mahjong-dev.pages.dev');
  assert.ok(typeof project.production_branch === 'string' && project.production_branch.length > 0);
  assert.ok(!project.source, 'Git-connected Pages projects are not accepted');
  return { name: project.name, subdomain: project.subdomain, branch: project.production_branch };
}
