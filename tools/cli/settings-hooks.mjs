import { projectPaths } from './install-map.mjs';

const hookDir = `$CLAUDE_PROJECT_DIR/${projectPaths.hooks}`;

const houseHooks = {
  PreToolUse: { matcher: 'Bash', script: 'guard-bash.sh', timeout: 10 },
  PostToolUse: { matcher: 'Edit|Write|MultiEdit', script: 'format-on-edit.sh', timeout: 30 },
  SessionStart: { matcher: 'compact', script: 'post-compact.sh', timeout: 10 },
};

const commandFor = (script) => `bash "${hookDir}/${script}"`;
const isHouseHook = (hook) => typeof hook?.command === 'string' && hook.command.includes(hookDir);

export function mergeHouseHooks(settings) {
  const next = structuredClone(settings ?? {});
  next.hooks ??= {};
  for (const [event, groups] of Object.entries(next.hooks)) {
    next.hooks[event] = (Array.isArray(groups) ? groups : [])
      .map((group) => ({ ...group, hooks: (group?.hooks ?? []).filter((hook) => !isHouseHook(hook)) }))
      .filter((group) => group.hooks.length);
    if (!next.hooks[event].length) delete next.hooks[event];
  }
  for (const [event, { matcher, script, timeout }] of Object.entries(houseHooks)) {
    const hook = { type: 'command', command: commandFor(script), timeout };
    next.hooks[event] = [...(next.hooks[event] ?? []), { matcher, hooks: [hook] }];
  }
  return next;
}

export function missingHouseHooks(settings) {
  return Object.entries(houseHooks)
    .filter(
      ([event, { script }]) =>
        ![settings?.hooks?.[event] ?? []].flat().some((group) =>
          (group?.hooks ?? []).some((hook) => hook.command === commandFor(script)),
        ),
    )
    .map(([, { script }]) => script);
}
