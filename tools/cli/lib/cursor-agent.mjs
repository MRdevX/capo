// A capo subagent rewritten for Cursor, which reads only name, description, model, readonly and
// is_background from .cursor/agents (HR-0042). Tool lists become readonly; model and effort are left out.
const KEPT = ['name', 'description'];

function frontmatterFields(frontmatter) {
  const fields = [];
  for (const line of frontmatter.split('\n')) {
    const key = /^([A-Za-z_]+):/.exec(line)?.[1];
    if (key) fields.push({ key, lines: [line] });
    else if (fields.length) fields.at(-1).lines.push(line);
  }
  return fields;
}

export function cursorAgent(text) {
  const [, frontmatter, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  if (frontmatter === undefined) throw new Error('subagent has no frontmatter');
  const fields = frontmatterFields(frontmatter);
  const disallowed = fields.find((field) => field.key === 'disallowedTools')?.lines.join(' ') ?? '';
  const readonly = /\b(Edit|Write)\b/.test(disallowed);
  const kept = fields.filter((field) => KEPT.includes(field.key)).flatMap((field) => field.lines);
  return ['---', ...kept, ...(readonly ? ['readonly: true'] : []), '---', body].join('\n');
}
