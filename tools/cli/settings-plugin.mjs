// The project settings that load capo's skills and agents from the plugin instead of a vendored copy.
import { capoMarketplace, capoPlugin } from './install-map.mjs';

export function mergeCapoPlugin(settings) {
  const next = structuredClone(settings ?? {});
  next.extraKnownMarketplaces = { ...next.extraKnownMarketplaces, ...capoMarketplace };
  next.enabledPlugins = { ...next.enabledPlugins, [capoPlugin]: true };
  return next;
}

export const capoPluginEnabled = (settings) => settings?.enabledPlugins?.[capoPlugin] === true;
