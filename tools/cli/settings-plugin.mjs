// The project settings that load capo's skills and agents from the plugin instead of a vendored copy.
import { capoMarketplace, capoPlugin } from './install-map.mjs';

export function mergeCapoPlugin(settings) {
  const next = structuredClone(settings ?? {});
  next.extraKnownMarketplaces = { ...next.extraKnownMarketplaces, ...capoMarketplace };
  next.enabledPlugins = { ...next.enabledPlugins, [capoPlugin]: true };
  return next;
}

// Vendored skills need the user-level plugin off here, or Claude Code and Cursor load each one twice.
export function disableCapoPlugin(settings) {
  const next = structuredClone(settings ?? {});
  next.enabledPlugins = { ...next.enabledPlugins, [capoPlugin]: false };
  return next;
}

export const capoPluginDisabled = (settings) => settings?.enabledPlugins?.[capoPlugin] === false;

export const capoPluginEnabled = (settings) => settings?.enabledPlugins?.[capoPlugin] === true;
