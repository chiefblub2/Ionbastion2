/** What a link says about the campaign it belongs to. */
export interface Campaign {
  source?: string;
  medium?: string;
  name?: string;
  id?: string;
  content?: string;
  term?: string;
  /** All of the above as one text, always in the same order. */
  utmQuery: string;
}
const FIELDS = { utm_source: "source", utm_medium: "medium", utm_campaign: "name", utm_id: "id", utm_content: "content", utm_term: "term" } as const;
/** Codes only: whatever could be a sentence, an address or a name with a space in it is left out. */
const CODE = /^[\w.-]{1,80}$/;

/** The value of a key that stands in the address exactly once. */
export function single(query: URLSearchParams, key: string) {
  const all = query.getAll(key);
  return all.length === 1 ? all[0] : undefined;
}

/** The accepted campaign parameters of an address, in the order of `FIELDS`. */
export function utmOf(search: string): [key: keyof typeof FIELDS, value: string][] {
  const query = new URLSearchParams(search);
  return (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).flatMap((key) => {
    const value = single(query, key);
    return value !== undefined && CODE.test(value) ? [[key, value] as [typeof key, string]] : [];
  });
}

/** Nothing when the address names no campaign. */
export function readCampaign(search: string): Campaign | undefined {
  const pairs = utmOf(search);
  if (!pairs.length) return;
  return { ...Object.fromEntries(pairs.map(([key, value]) => [FIELDS[key], value])), utmQuery: new URLSearchParams(pairs).toString() };
}
