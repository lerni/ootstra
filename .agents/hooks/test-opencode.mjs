import assert from 'node:assert/strict';
import guard from './opencode/index.js';

let evaluate;
await guard.setup({ permission: { hook(name, callback) {
  assert.equal(name, 'evaluate');
  evaluate = callback;
} } });

for (const [effect, resources, expected] of [
  ['allow', ['git status'], 'allow'],
  ['ask', ['git status'], 'ask'],
  ['deny', ['gh pr list'], 'deny'],
  ['allow', ['git push'], 'ask'],
  ['allow', ['gh --help'], 'ask'],
  ['ask', ['git push', 'ssh live'], 'deny'],
  ['allow', ['php vendor/bin/sake tasks:PopulateTask'], 'deny'],
  ['allow', [], 'deny'],
]) {
  const event = { action: 'shell', effect, resources };
  await evaluate(event);
  assert.equal(event.effect, expected, resources.join(', '));
}

for (const [action, resource, expected] of [
  ['webfetch', '/dev/tasks/PopulateTask', 'deny'],
  ['tool.use', 'silverstripe-local:populate_task', 'deny'],
  ['read', 'PopulateTask.php', 'allow'],
]) {
  const event = { action, effect: 'allow', resources: [resource] };
  await evaluate(event);
  assert.equal(event.effect, expected);
}
