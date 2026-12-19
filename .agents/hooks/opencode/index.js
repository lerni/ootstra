import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const guard = fileURLToPath(new URL('../guard.py', import.meta.url));

// OpenCode v2 passes scanner-extracted commands to the permission evaluator.
// Never turn an existing ask/deny into an allow.
export default {
  id: 'project-command-guard',
  async setup(ctx) {
    await ctx.permission.hook('evaluate', (event) => {
      if (event.effect === 'deny') return;
      if (event.action !== 'shell') {
        if (['webfetch', 'tool.use'].includes(event.action) &&
            event.resources.some((r) => /populate[_-]?task/i.test(r))) {
          event.effect = 'deny';
          event.message = 'PopulateTask is prohibited.';
        }
        return;
      }
      const result = spawnSync('python3', ['-I', '-B', guard, 'opencode'], {
        input: JSON.stringify({ resources: event.resources }),
        encoding: 'utf8',
        timeout: 3000,
      });
      if (result.status === 0) {
        try {
          const response = JSON.parse(result.stdout);
          if (Object.keys(response).length === 0) return;
          if (['ask', 'deny'].includes(response.permissionDecision)) {
            event.effect = response.permissionDecision;
            event.message = response.permissionDecisionReason;
            return;
          }
        } catch {
          // Invalid guard output must not grant permission.
        }
      }
      event.effect = 'deny';
      event.message = 'Project command guard unavailable. Check Python 3 and .agents/hooks/guard.py.';
    });
  },
};
