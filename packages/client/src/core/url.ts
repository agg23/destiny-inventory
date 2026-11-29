import type { DimItem } from "app/inventory/item-types";

import { CLASSES } from "./collections/terms.ts";
import { guest, guestParam, SEPARATOR } from "./profile/guest.ts";

interface Codec<T> {
  read: (raw: string | undefined) => T;
  write: (value: T) => string | undefined;
}

const text = (): Codec<string | undefined> => ({
  read: (raw) => (raw === undefined || raw === "" ? undefined : raw),
  write: (value) => (value === "" ? undefined : value),
});

const filled = (fallback: string): Codec<string> => ({
  read: (raw) => (raw === undefined || raw === "" ? fallback : raw),
  write: (value) => (value === fallback ? undefined : value),
});

const choice = <T extends string>(
  allowed: readonly T[],
  fallback: T,
): Codec<T> => ({
  read: (raw) => allowed.find((one) => one === raw) ?? fallback,
  write: (value) => (value === fallback ? undefined : value),
});

const flag = (): Codec<boolean> => ({
  read: (raw) => raw === "1",
  write: (value) => (value ? "1" : undefined),
});

const flagOn = (): Codec<boolean> => ({
  read: (raw) => raw !== "0",
  write: (value) => (value ? undefined : "0"),
});

const count = (): Codec<number | undefined> => ({
  read: (raw) => {
    const parsed = raw === undefined ? Number.NaN : Number.parseInt(raw, 10);

    return Number.isFinite(parsed) ? parsed : undefined;
  },
  write: (value) => value?.toString(),
});

const ids = (): Codec<string[]> => ({
  read: (raw) => (raw === undefined || raw === "" ? [] : raw.split(SEPARATOR)),
  write: (value) => (value.length === 0 ? undefined : value.join(SEPARATOR)),
});

const HISTORY_TABS = ["recent", "series", "map"] as const;

export type HistoryTab = (typeof HISTORY_TABS)[number];

export const TRIAGE_STEPS = ["tag", "compare", "trash"] as const;

export type TriageStep = (typeof TRIAGE_STEPS)[number];

export const TRIAGE_SORTS = ["received", "power", "name", "type"] as const;

export type TriageSort = (typeof TRIAGE_SORTS)[number];

export const GROUPINGS = ["type", "source"] as const;

export type Grouping = (typeof GROUPINGS)[number];

export const LAYOUTS = ["grid", "list"] as const;

export type Layout = (typeof LAYOUTS)[number];

export const STAT_PERIODS = ["24h", "7d", "30d", "all"] as const;

export type StatPeriod = (typeof STAT_PERIODS)[number];

export const ACTIVITY_FILTERS = ["all", "autotagged"] as const;

export type ActivityFilter = (typeof ACTIVITY_FILTERS)[number];

export const KILL_MODES = ["all", "pve", "pvp"] as const;

export type KillMode = (typeof KILL_MODES)[number];

export const USAGE_RARITIES = ["exotic", "legendary"] as const;

export type UsageRarity = (typeof USAGE_RARITIES)[number];

export const USAGE_SORTS = ["fewest", "most", "name"] as const;

export type UsageSort = (typeof USAGE_SORTS)[number];

export const KINDS = ["weapon", "armor"] as const;

export type Kind = (typeof KINDS)[number];

export const LOOK_MODES = ["armor", "weapons"] as const;

export type LookMode = (typeof LOOK_MODES)[number];

export const BODIES = ["a", "b"] as const;

export const TRIUMPH_TREES = ["triumphs", "seals"] as const;

export type TriumphTree = (typeof TRIUMPH_TREES)[number];

const PARAMS = {
  q: filled(""),
  guest: text(),
  character: text(),
  pin: ids(),
  compare: flag(),
  realm: text(),
  view: choice(HISTORY_TABS, "recent"),
  range: filled("30d"),
  from: text(),
  days: count(),
  metric: text(),
  open: ids(),
  shown: count(),
  rung: text(),
  run: text(),
  step: choice(TRIAGE_STEPS, "tag"),
  sort: choice(TRIAGE_SORTS, "received"),
  tagged: flag(),
  guard: flagOn(),
  dry: flag(),
  tag: filled("junk"),
  group: count(),
  kind: choice(KINDS, "weapon"),
  by: choice(GROUPINGS, "type"),
  layout: choice(LAYOUTS, "grid"),
  period: choice(STAT_PERIODS, "24h"),
  day: text(),
  currency: count(),
  activities: choice(ACTIVITY_FILTERS, "all"),
  xp: flag(),
  weapons: flag(),
  weapon: ids(),
  kills: choice(KILL_MODES, "all"),
  usage: flag(),
  rarity: choice(USAGE_RARITIES, "exotic"),
  order: choice(USAGE_SORTS, "fewest"),
  link: text(),
  mode: choice(LOOK_MODES, "armor"),
  class: choice(CLASSES, "titan"),
  body: choice(BODIES, "a"),
  helmet: ids(),
  arms: ids(),
  chest: ids(),
  legs: ids(),
  classitem: ids(),
  tree: choice(TRIUMPH_TREES, "triumphs"),
  node: count(),
  incomplete: flag(),
};

export type Params = {
  [K in keyof typeof PARAMS]: (typeof PARAMS)[K] extends Codec<infer T>
    ? T
    : never;
};

export type ParamKey = keyof Params;

export const readParam = <K extends ParamKey>(
  key: K,
  raw: string | undefined,
): Params[K] => (PARAMS[key] as unknown as Codec<Params[K]>).read(raw);

export const writeParams = (
  patch: Partial<Params>,
): Record<string, string | undefined> => {
  const written: Record<string, string | undefined> = {};

  for (const key of Object.keys(patch) as ParamKey[]) {
    written[key] = (PARAMS[key] as unknown as Codec<Params[ParamKey]>).write(
      patch[key] as Params[ParamKey],
    );
  }

  return written;
};

export const TABS = [
  "vault",
  "triage",
  "collections",
  "triumphs",
  "activities",
  "todo",
  "history",
  "stats",
  "loadouts",
  "looks",
] as const;

export type Tab = (typeof TABS)[number];

const withParam = (href: string, param: string): string =>
  `${href}${href.includes("?") ? "&" : "?"}${param}`;

// Links drop unlisted params; carry guest along
const scoped = (href: string): string => {
  const who = guest();

  if (who === undefined) {
    return href;
  }

  return withParam(href, `guest=${guestParam(who)}`);
};

// Each tab starts with a clean filter
export const tabHref = (tab: Tab): string => scoped(`/${tab}`);

// The router hands back the path segment still encoded
export const activityLabel = (raw: string | undefined): string | undefined => {
  if (raw === undefined) {
    return undefined;
  }

  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

export const activityHref = (label: string, rung: string | undefined): string =>
  scoped(
    `/history/activity/${encodeURIComponent(label)}${
      rung === undefined ? "" : `?rung=${encodeURIComponent(rung)}`
    }`,
  );

export const guideHref = (name: string): string =>
  scoped(`/activities/guide/${encodeURIComponent(name)}`);

export const collectionsHref = (
  path: string,
  patch: Partial<Params>,
): string => {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(writeParams(patch))) {
    if (value !== undefined) {
      params.set(key, value);
    }
  }

  const search = params.toString();

  return scoped(search === "" ? path : `${path}?${search}`);
};

export const entryHref = (
  itemHash: number,
  patch: Partial<Params> = {},
): string => collectionsHref(`/collections/${itemHash}`, patch);

export const itemEntryHref = (item: DimItem): string =>
  entryHref(item.hash, { kind: item.bucket.inArmor ? "armor" : "weapon" });

/** light.gg resolves a bare item hash to its page */
export const lightGgHref = (itemHash: number): string =>
  `https://www.light.gg/db/items/${itemHash}`;

export const vaultHref = (query: string, pin: string | undefined): string => {
  const params = new URLSearchParams({ q: query });

  if (pin !== undefined) {
    params.set("pin", pin);
  }

  return scoped(`/vault?${params.toString()}`);
};

export const runHref = (
  label: string,
  rung: string | undefined,
  instanceId: string,
): string => withParam(activityHref(label, rung), `run=${instanceId}`);
