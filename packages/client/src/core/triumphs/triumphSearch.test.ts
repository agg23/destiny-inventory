import { describe, expect, it, vi } from "vitest";

import {
  categoryMatcher,
  queryCategory,
  TRIUMPH_SEARCH,
  triumphFilter,
  withCategory,
} from "./triumphSearch.ts";
import type { Triumph } from "./triumphs.ts";

vi.mock("./recordRewards.ts", () => {
  const table = new Map([
    [
      2,
      {
        hash: 2,
        kinds: ["droprate"],
        drops: [{ name: "Vex Mythoclast", item: 4289226715 }],
      },
    ],
  ]);

  return { recordRewards: () => table };
});

vi.mock("./triumphs.ts", async (importOriginal) => {
  const leaf = (label: string) => ({
    hash: 0,
    label,
    title: undefined,
    badge: undefined,
    records: [],
  });
  const group = (label: string, leaves: string[], category = label) => ({
    hash: 0,
    label,
    category,
    leaves: leaves.map(leaf),
  });

  return {
    ...(await importOriginal<typeof import("./triumphs.ts")>()),
    triumphSections: (tree: string) =>
      tree === "triumphs"
        ? [
            { label: "Teamwork", groups: [group("Raids", ["Prophecy"])] },
            {
              label: "Kepler",
              groups: [group("World", ["Guardians"], "Kepler World")],
            },
            {
              label: "Nessus",
              groups: [group("World", ["Mixed"], "Nessus World")],
            },
            { label: "Monument", groups: [group("Combat", ["Targets"])] },
            { label: "Lifetime", groups: [group("New Light", ["Combatants"])] },
          ]
        : [],
  };
});

const triumph = (hash: number, patch: Partial<Triumph>): Triumph => ({
  hash,
  name: "",
  description: "",
  icon: undefined,
  objectives: [],
  progress: 0,
  goal: 1,
  step: undefined,
  steps: 0,
  complete: false,
  redeemed: false,
  secret: false,
  gilding: false,
  points: 0,
  ...patch,
});

const TRIUMPHS = [
  triumph(1, { name: "Flawless Prophecy", points: 30 }),
  triumph(2, { name: "Flawless Vault of Glass", points: 20, complete: true }),
  triumph(3, { name: "Secret triumph", secret: true, steps: 3 }),
  triumph(4, {
    name: "Curator",
    description: "Collect them all",
    points: 5,
    complete: true,
    redeemed: true,
  }),
  triumph(5, {
    name: "Defeat Guardians",
    objectives: [{ label: "Guardians", progress: 90, goal: 100 }],
  }),
  triumph(6, {
    name: "Mixed",
    objectives: [
      { label: "Kills", progress: 50, goal: 100 },
      { label: "Visit", progress: 1, goal: 1 },
    ],
  }),
  triumph(7, {
    name: "Checkbox",
    objectives: [{ label: "Done", progress: 1, goal: 1 }],
  }),
  triumph(8, { name: "Defeat Combatants" }),
  triumph(9, { name: "Hit Targets" }),
];

const CATEGORIES: Record<number, string[]> = {
  1: ["Teamwork", "Raids", "Prophecy"],
  5: ["Kepler", "World", "Kepler World", "Guardians"],
  6: ["Nessus", "World", "Nessus World", "Mixed"],
  8: ["Lifetime", "New Light", "New Light", "Combatants"],
  9: ["Monument", "Combat", "Combat", "Targets"],
};

const found = (query: string): number[] => {
  const test = triumphFilter(query);

  return TRIUMPHS.filter((one) => test(one, CATEGORIES[one.hash] ?? [])).map(
    (one) => one.hash,
  );
};

describe("triumphFilter", () => {
  it("compares points", () => {
    expect(found("points:>=20")).toEqual([1, 2]);
    expect(found("points:<10")).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });

  it("compares percent on counter triumphs only", () => {
    expect(found("progress:>=80")).toEqual([5]);
    expect(found("progress:>=75")).toEqual([5, 6]);
    expect(found("progress:<100")).toEqual([5, 6]);
    expect(found("is:almostcomplete")).toEqual([5, 6]);
  });

  it("tells unclaimed from claimed", () => {
    expect(found("is:unclaimed")).toEqual([2]);
    expect(found("is:complete -is:unclaimed")).toEqual([4]);
  });

  it("reads secret and multi-step", () => {
    expect(found("is:secret is:multistep")).toEqual([3]);
  });

  it("reads reward kinds and drop rate targets", () => {
    expect(found("reward:droprate")).toEqual([2]);
    expect(found("droprate:mythoclast")).toEqual([2]);
  });

  it("matches plain text against names and descriptions", () => {
    expect(found("flawless")).toEqual([1, 2]);
    expect(found("collect")).toEqual([4]);
  });

  it("only takes a full category name", () => {
    expect(TRIUMPH_SEARCH.valid("category:kepler")).toBe(true);
    expect(TRIUMPH_SEARCH.valid("category:kep")).toBe(false);
    expect(TRIUMPH_SEARCH.valid("-category:kep")).toBe(false);
    expect(found("category:combat")).toEqual([9]);
    expect(found("category:world")).toEqual([5, 6]);
    expect(found('category:"kepler world"')).toEqual([5]);
  });

  it("filters on the completed category while typing", () => {
    expect(found("category:rai")).toEqual([1]);
    expect(found("category:zzz")).toEqual([]);
    expect(found("category:new")).toEqual([8]);
    expect(found("category:light")).toEqual([8]);
  });
});

describe("withCategory", () => {
  it("adds, swaps, and drops the category term", () => {
    expect(withCategory("is:almostcomplete", "Kepler World")).toBe(
      'is:almostcomplete category:"kepler world"',
    );
    expect(
      withCategory(
        'is:almostcomplete category:"kepler world" points:>5',
        "Raids",
      ),
    ).toBe("is:almostcomplete category:raids points:>5");
    expect(withCategory("category:raids is:complete", undefined)).toBe(
      "is:complete",
    );
    expect(withCategory("-category:raids", "Raids")).toBe(
      "-category:raids category:raids",
    );
    expect(queryCategory('flawless category:"kepler world"')).toBe(
      'category:"kepler world"',
    );
  });
});

describe("categoryMatcher", () => {
  it("reads the term the way the filter does", () => {
    const test = categoryMatcher('is:complete category:"kepler w')!;

    expect(test("Kepler World")).toBe(true);
    expect(test("Kepler")).toBe(false);
    expect(categoryMatcher('category:"kepler w"')!("Kepler World")).toBe(false);
    expect(categoryMatcher("is:complete")).toBeUndefined();
  });
});
