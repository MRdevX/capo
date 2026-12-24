// Preloaded with `node --import` in the Linear tests: replaces fetch with canned GraphQL answers from
// $FAKE_LINEAR_RESPONSES, a list of { match, data } where `match` is a substring of the query. Optional
// `id` and `after` must equal those variables. Every query is appended to $FAKE_LINEAR_LOG.
import { appendFileSync, readFileSync } from 'node:fs';

globalThis.fetch = async (_url, { body }) => {
  const { query, variables } = JSON.parse(body);
  appendFileSync(process.env.FAKE_LINEAR_LOG, `${JSON.stringify({ query, variables })}\n`);
  const responses = JSON.parse(readFileSync(process.env.FAKE_LINEAR_RESPONSES, 'utf8'));
  const hit = responses.find(({ match, id, after }) => {
    if (!query.includes(match)) return false;
    if (id !== undefined && variables.id !== id) return false;
    if (after !== undefined && (variables.after ?? null) !== after) return false;
    return true;
  });
  if (hit?.httpStatus) {
    return {
      ok: false,
      status: hit.httpStatus,
      json: async () => ({}),
      text: async () => hit.text ?? 'unavailable',
    };
  }
  const payload = hit ? { data: hit.data, ...(hit.errors ? { errors: hit.errors } : {}) } : { errors: [{ message: `no fake for ${query.slice(0, 60)}` }] };
  return { ok: true, status: 200, json: async () => payload, text: async () => JSON.stringify(payload) };
};
