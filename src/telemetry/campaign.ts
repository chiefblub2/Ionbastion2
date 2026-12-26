/** What a link says about the campaign it belongs to, exactly as it was written. */
export interface Campaign {
  source?: string;
  medium?: string;
  name?: string;
  id?: string;
  content?: string;
  term?: string;
  /** All of the above as one text, always in the same order, with every value of a key that comes more than once. */
  utmQuery: string;
}
const FIELDS = { utm_source: "source", utm_medium: "medium", utm_campaign: "name", utm_id: "id", utm_content: "content", utm_term: "term" } as const;

/** The value of a key that stands in the address exactly once. */
export function single(query: URLSearchParams, key: string) {
  const all = query.getAll(key);
  return all.length === 1 ? all[0] : undefined;
}

/** The campaign parameters of an address in the order of `FIELDS`. Nothing about a value is judged or changed. */
export const utmOf = (query: URLSearchParams) => Object.keys(FIELDS).flatMap((key) => query.getAll(key).map((value): [key: string, value: string] => [key, value]));

/** Nothing when the address names no campaign. Of a key that comes more than once the first value counts. */
export function readCampaign(query: URLSearchParams): Campaign | undefined {
  const pairs = utmOf(query);
  if (!pairs.length) return;
  const fields = Object.entries(FIELDS).flatMap(([key, field]) => (query.has(key) ? [[field, query.get(key)]] : []));
  return { ...Object.fromEntries(fields), utmQuery: new URLSearchParams(pairs).toString() };
}
