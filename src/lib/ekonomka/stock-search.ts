export type StockSearchRecord = {
  id: string;
  status: string;
  fields: string[];
};

export function foldStockText(value: string) {
  return value.trim().toLowerCase().replace(/ё/g, "е");
}

export function stockSearchTokens(value: string) {
  return foldStockText(value).split(/[^\p{L}\p{N}]+/u).filter((token) => token.length > 0);
}

export function stockHaystack(fields: string[]) {
  return foldStockText(fields.filter(Boolean).join(" "));
}

/** Partial token match: every query token must appear in the folded haystack. */
export function stockMatchesQuery(fields: string[], query: string) {
  const needle = foldStockText(query);
  if (!needle) return true;
  const hay = stockHaystack(fields);
  if (hay.includes(needle)) return true;
  const tokens = stockSearchTokens(needle);
  return tokens.length > 0 && tokens.every((token) => hay.includes(token));
}

export function searchStockRecords<T extends StockSearchRecord>(records: T[], query: string) {
  const needle = foldStockText(query);
  if (!needle) return records;
  return records.filter((record) => stockMatchesQuery(record.fields, needle));
}
