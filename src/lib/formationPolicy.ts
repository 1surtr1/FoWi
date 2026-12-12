export const FORMATION_EXCLUDED_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT"] as const;

const excluded = new Set<string>(FORMATION_EXCLUDED_SYMBOLS);

/**
 * Digash-style formation universe rule: BTC, ETH and SOL are never passed
 * through FoWi's formation detectors. The ordinary chart remains available.
 */
export function isFormationSymbolAllowed(symbol: string): boolean {
  const normalized = symbol.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!normalized) return false;
  const quoteStripped = normalized.endsWith("USDT") ? normalized : normalized + "USDT";
  return !excluded.has(quoteStripped);
}
