import type { DimItem } from "app/inventory/item-types";
import type {
  ItemFilterDefinition,
  ItemSearchConfig,
  SuggestionsContext,
} from "app/search/items/item-filter-types";
import {
  parseQuery,
  quoteFilterString,
  type QueryAST,
} from "app/search/query-parser";
import { buildFiltersMap, buildSearchConfig } from "app/search/search-config";
import {
  makeSearchFilterFactory,
  parseAndValidateQuery,
} from "app/search/search-filter";
import { matchText } from "app/search/text-utils";
import { sumBy } from "es-toolkit";

import { REWARD_KINDS, type SlimRecordReward } from "@dvm/defs-core";

import { defs } from "../profile/defs.ts";
import { makeComplete } from "../search/complete.ts";
import {
  autocompleteRows,
  type SearchEngine,
  type Suggestion,
} from "../search/search.ts";
import { recordRewards } from "./recordRewards.ts";
import { leafCategories, triumphSections, type Triumph } from "./triumphs.ts";

type StandIn = DimItem & { triumph: Triumph; categories: string[] };

const triumphOf = (item: DimItem): Triumph => (item as StandIn).triumph;

const rewardOf = (item: DimItem): SlimRecordReward | undefined =>
  recordRewards().get(triumphOf(item).hash);

const ALMOST_COMPLETE_PERCENT = 75;

const percentOf = (triumph: Triumph): number | undefined => {
  const { objectives } = triumph;

  if (!objectives.some((objective) => objective.goal > 1)) {
    return undefined;
  }

  return (
    (100 *
      sumBy(objectives, (objective) =>
        objective.goal === 0 ? 1 : objective.progress / objective.goal,
      )) /
    objectives.length
  );
};

const CATEGORY_TERM =
  /(^|\s)category:("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\S+)/;

/** The search term that picks a category */
export const categoryTerm = (category: string): string =>
  `category:${quoteFilterString(category.toLowerCase())}`;

/** The query's first category term, as typed */
export const queryCategory = (query: string): string | undefined =>
  CATEGORY_TERM.exec(query)?.[0].trim();

/** Swaps the query's category term for another, or drops it */
export const withCategory = (
  query: string,
  category: string | undefined,
): string => {
  const term = category === undefined ? "" : categoryTerm(category);

  if (!CATEGORY_TERM.test(query)) {
    return `${query.trim()} ${term}`.trim();
  }

  return query
    .replace(CATEGORY_TERM, (_, lead: string) => lead + term)
    .replace(/\s{2,}/g, " ")
    .trim();
};

const allCategories = (): string[] =>
  (["triumphs", "seals"] as const).flatMap((tree) =>
    triumphSections(tree).flatMap((section) =>
      section.groups.flatMap((group) =>
        group.leaves.flatMap((leaf) => leafCategories(section, group, leaf)),
      ),
    ),
  );

const STATES: [string, string, (triumph: Triumph) => boolean][] = [
  ["complete", "Shows completed triumphs", (triumph) => triumph.complete],
  ["incomplete", "Shows unfinished triumphs", (triumph) => !triumph.complete],
  [
    "unclaimed",
    "Shows completed triumphs not yet claimed",
    (triumph) => triumph.complete && !triumph.redeemed,
  ],
  [
    "almostcomplete",
    `Shows unfinished counter triumphs at ${ALMOST_COMPLETE_PERCENT}% or more`,
    (triumph) =>
      !triumph.complete && (percentOf(triumph) ?? 0) >= ALMOST_COMPLETE_PERCENT,
  ],
  ["secret", "Shows secret triumphs", (triumph) => triumph.secret],
  [
    "multistep",
    "Shows triumphs with more than one step",
    (triumph) => triumph.steps > 1,
  ],
  [
    "gilding",
    "Shows triumphs that count toward gilding a title",
    (triumph) => triumph.gilding,
  ],
];

const triumphFilters: ItemFilterDefinition[] = [
  {
    keywords: "keyword",
    description: "Shows triumphs by name or description",
    format: "freeform",
    filter: ({ filterValue, language }) => {
      const test = matchText(filterValue, language, false);

      return (item) => {
        const triumph = triumphOf(item);

        return test(triumph.name) || test(triumph.description);
      };
    },
  },
  ...STATES.map(([keyword, description, test]): ItemFilterDefinition => ({
    keywords: keyword,
    description,
    filter: () => (item) => test(triumphOf(item)),
  })),
  {
    keywords: "points",
    description: "Shows triumphs by the points they are worth",
    format: "range",
    filter:
      ({ compare }) =>
      (item) =>
        // Range filters always get a comparator
        compare!(triumphOf(item).points),
  },
  {
    keywords: "category",
    description: "Shows triumphs under a category from the side list",
    format: "freeform",
    suggestionsGenerator: () => [...new Set(allCategories().map(categoryTerm))],
    filter:
      ({ filterValue }) =>
      (item) =>
        (item as StandIn).categories.some(
          (label) => label.toLowerCase() === filterValue,
        ),
  },
  {
    keywords: "progress",
    description:
      "Shows triumphs by percent complete, skipping ones with no counter",
    format: "range",
    filter:
      ({ compare }) =>
      (item) => {
        const percent = percentOf(triumphOf(item));

        return percent !== undefined && compare!(percent);
      },
  },
  {
    keywords: "reward",
    description: "Shows triumphs by the kind of reward they give",
    format: "query",
    suggestions: [...REWARD_KINDS],
    destinyVersion: 2,
    filter:
      ({ filterValue }) =>
      (item) =>
        !!rewardOf(item)?.kinds.includes(filterValue as never),
  },
  {
    keywords: "droprate",
    description: "Shows triumphs that raise an exotic's drop rate",
    format: "freeform",
    suggestionsGenerator: () => [
      ...new Set(
        [...recordRewards().values()].flatMap((reward) =>
          reward.drops.map(
            (drop) => `droprate:${quoteFilterString(drop.name.toLowerCase())}`,
          ),
        ),
      ),
    ],
    filter: ({ filterValue, language }) => {
      const test = matchText(filterValue, language, false);

      return (item) => !!rewardOf(item)?.drops.some((drop) => test(drop.name));
    },
  },
];

const FILTERS_MAP = buildFiltersMap(2, triumphFilters);

interface Built {
  rewards: Map<number, SlimRecordReward>;
  defs: ReturnType<typeof defs>;
  categories: Set<string>;
  config: ItemSearchConfig;
  complete: (term: string) => string[];
}

let built: Built | undefined = undefined;

// Suggestions come from the rewards table and the defs
const prepare = (): Built => {
  const rewards = recordRewards();
  const loaded = defs();

  if (built?.rewards === rewards && built.defs === loaded) {
    return built;
  }

  const suggestions: SuggestionsContext = { allItems: [], customStats: [] };
  const config = buildSearchConfig("en", suggestions, FILTERS_MAP);
  const prepared = {
    rewards,
    defs: loaded,
    categories: new Set(
      allCategories().map((category) => category.toLowerCase()),
    ),
    config,
    complete: makeComplete(config),
  };

  built = prepared;

  return prepared;
};

const categoryValues = (ast: QueryAST): string[] => {
  switch (ast.op) {
    case "filter":
      return ast.type === "category" ? [ast.args] : [];
    case "not":
      return categoryValues(ast.operand);
    case "and":
    case "or":
      return ast.operands.flatMap(categoryValues);
    case "noop":
      return [];
  }
};

// Freeform takes anything, but a category has to be a full name
const valid = (query: string): boolean => {
  if (!parseAndValidateQuery(query, FILTERS_MAP).valid) {
    return false;
  }

  const { categories } = prepare();

  return categoryValues(parseQuery(query)).every((value) =>
    categories.has(value),
  );
};

const suggest = (query: string, caret: number): Suggestion[] => {
  const { config, complete } = prepare();

  return autocompleteRows(query, caret, complete, config);
};

// category:pale tops out at category:"the pale heart"
const completion = (query: string, caret: number): string | undefined => {
  if (query === "" || valid(query)) {
    return undefined;
  }

  return suggest(query, caret)[0]?.query;
};

export const TRIUMPH_SEARCH: SearchEngine = {
  suggest,
  completion,
  valid,
  recents: "dvm.triumphSearches",
};

/** Tests side list labels against the query's category term, completed like the filter */
export const categoryMatcher = (
  query: string,
): ((label: string) => boolean) | undefined => {
  const applied = completion(query, query.length) ?? query;
  const value = CATEGORY_TERM.exec(applied)?.[2];

  if (value === undefined) {
    return undefined;
  }

  const name = /^["']/.test(value)
    ? value.slice(1, -1).replace(/\\(.)/g, "$1")
    : value;

  return (label) => label.toLowerCase() === name.toLowerCase();
};

/** Compiles a query into a triumph predicate, completing an unfinished term */
export const triumphFilter = (
  query: string,
): ((triumph: Triumph, categories: string[]) => boolean) => {
  const { config } = prepare();
  // The filters read nothing off the context
  const context = { language: "en" } as never;
  const applied = completion(query, query.length) ?? query;
  const test = makeSearchFilterFactory(config, context)(applied);

  return (triumph, categories) =>
    !!test({ triumph, categories, name: triumph.name } as unknown as StandIn);
};
