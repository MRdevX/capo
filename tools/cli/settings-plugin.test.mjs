import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capoPluginEnabled, mergeCapoPlugin } from './settings-plugin.mjs';

test('enables capo from its marketplace and keeps the other plugins and settings', () => {
  const merged = mergeCapoPlugin({
    permissions: { deny: ['Read(./.env)'] },
    enabledPlugins: { 'other@market': true, 'capo@capo': false },
    extraKnownMarketplaces: { market: { source: { source: 'github', repo: 'someone/market' } } },
  });
  assert.deepEqual(merged.permissions, { deny: ['Read(./.env)'] });
  assert.deepEqual(merged.enabledPlugins, { 'other@market': true, 'capo@capo': true });
  assert.deepEqual(Object.keys(merged.extraKnownMarketplaces), ['market', 'capo']);
  assert.deepEqual(merged.extraKnownMarketplaces.capo, { source: { source: 'github', repo: 'MRdevX/capo' } });
  assert.ok(capoPluginEnabled(merged));
});

test('merging twice gives the same settings, and missing settings count as not enabled', () => {
  const once = mergeCapoPlugin({});
  assert.deepEqual(mergeCapoPlugin(once), once);
  assert.equal(capoPluginEnabled({}), false);
  assert.equal(capoPluginEnabled(undefined), false);
});
