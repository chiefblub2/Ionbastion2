import { single, utmOf } from "./campaign";

/** The page that loaded the game, made only of what is known to be harmless. */
export interface PageInfo {
  fullUrl: string;
  hostname: string;
  pathname: string;
  queryString: string;
  /** Absent without a referrer, or when it is none of `REFERRERS`. */
  referrerDomain?: string;
  title: string;
}

/** Where the game is published. On any other address the page says nothing about itself. */
const HOMES = ["https://chiefblub2.github.io/Ionbastion2/", ...(import.meta.env.DEV ? ["http://localhost:4180/"] : [])];
export const TITLE = "Ion Bastion 2: Xeno";
/** Sites a visit may come from; their subdomains count as the site itself (`www.reddit.com` is `reddit.com`). Any other could be somebody's private page. */
const REFERRERS = [
  "reddit.com", "google.com", "google.de", "google.at", "google.ch", "bing.com", "duckduckgo.com", "ecosia.org", "youtube.com", "facebook.com", "instagram.com", "tiktok.com",
  "x.com", "t.co", "bsky.app", "linkedin.com", "lnkd.in", "discord.com", "twitch.tv", "itch.io", "github.com", "ycombinator.com", "chiefblub2.github.io",
];
const QUALITIES = ["low", "medium", "high"];

function parse(address: string) {
  try {
    return new URL(address);
  } catch {
    return undefined;
  }
}

function referrerOf(referrer: string) {
  const url = parse(referrer);
  if (!url || !/^https?:$/.test(url.protocol)) return;
  return REFERRERS.find((site) => url.hostname === site || url.hostname.endsWith(`.${site}`));
}

/** `query`: that of the address, read once for the whole page. */
export function readPage(address: string, query: URLSearchParams, referrer: string): PageInfo | undefined {
  const url = parse(address);
  if (!url) return;
  const home = HOMES.find((h) => h === url.origin + url.pathname.replace(/index\.html$/, ""));
  if (!home) return;
  const quality = single(query, "quality");
  const queryString = new URLSearchParams([...utmOf(query), ...(quality && QUALITIES.includes(quality) ? [["quality", quality]] : [])]).toString();
  const { hostname, pathname } = new URL(home);
  const referrerDomain = referrerOf(referrer);
  return { fullUrl: home + (queryString && `?${queryString}`), hostname, pathname, queryString, ...(referrerDomain && { referrerDomain }), title: TITLE };
}
