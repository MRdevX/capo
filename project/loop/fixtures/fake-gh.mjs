#!/usr/bin/env node
// Stands in for `gh` in the loop tests. Routes come from $FAKE_GH_ROUTES, keyed `METHOD path` for `gh api` and by the
// first two words otherwise (`run list`, `auth status`). A route is a response or a list of responses served in turn,
// the last one repeating. Every call is appended to $FAKE_GH_LOG.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

const VALUE_FLAGS = new Set(['-X', '--method', '-H', '--header', '-f', '-F', '--field', '--raw-field', '--input', '-q', '--jq']);
const args = process.argv.slice(2);

function apiCall() {
  let method = 'GET';
  let path = null;
  const fields = {};
  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (VALUE_FLAGS.has(arg)) {
      const value = args[++i];
      if (arg === '-X' || arg === '--method') method = value;
      if (arg === '-f' || arg === '-F') fields[value.split('=')[0]] = value.slice(value.indexOf('=') + 1);
      continue;
    }
    if (!arg.startsWith('-') && path === null) path = arg;
  }
  const body = args.includes('--input') ? JSON.parse(readFileSync(0, 'utf8')) : Object.keys(fields).length ? fields : undefined;
  return { key: `${method} ${path}`, method, path, body };
}

const call = args[0] === 'api' ? apiCall() : { key: args.slice(0, 2).join(' ') };
appendFileSync(process.env.FAKE_GH_LOG, `${JSON.stringify({ ...call, args })}\n`);

const routes = JSON.parse(readFileSync(process.env.FAKE_GH_ROUTES, 'utf8'));
const route = routes[call.key];
if (route === undefined) {
  process.stderr.write(`fake gh: no route for ${call.key}`);
  process.exit(1);
}

let response = route;
if (Array.isArray(route?.sequence)) {
  const counter = `${process.env.FAKE_GH_LOG}.${Buffer.from(call.key).toString('hex')}`;
  const served = existsSync(counter) ? Number(readFileSync(counter, 'utf8')) : 0;
  writeFileSync(counter, String(served + 1));
  response = route.sequence[Math.min(served, route.sequence.length - 1)];
}

const { status = 0, body = null, stderr = '' } = response;
if (stderr) process.stderr.write(stderr);
if (body !== null) process.stdout.write(typeof body === 'string' ? body : JSON.stringify(body));
process.exit(status);
