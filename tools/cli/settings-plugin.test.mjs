import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capoPluginDisabled, capoPluginEnabled, disableCapoPlugin, mergeCapoPlugin } from './settings-plugin.mjs';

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

test('turning capo off keeps the other plugins and adds no marketplace', () => {
  const off = disableCapoPlugin({ enabledPlugins: { 'capo@capo': true, 'other@market': true } });
  assert.deepEqual(off.enabledPlugins, { 'capo@capo': false, 'other@market': true });
  assert.equal(off.extraKnownMarketplaces, undefined);
  assert.ok(capoPluginDisabled(off));
  assert.equal(capoPluginDisabled({}), false);
  assert.deepEqual(disableCapoPlugin(undefined).enabledPlugins, { 'capo@capo': false });
});
