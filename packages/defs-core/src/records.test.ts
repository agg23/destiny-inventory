import { describe, expect, it } from "vitest";

import { dropTarget, gearByName, recordReward } from "./records.ts";

describe("dropTarget", () => {
  it("reads every wording Bungie uses", () => {
    expect(dropTarget("Increases initial Vex Mythoclast drop rate.")).toBe(
      "Vex Mythoclast",
    );
    expect(dropTarget('Increases the initial drop rate for "Euphony"')).toBe(
      "Euphony",
    );
    expect(dropTarget("Increases initial chance for Heirloom to drop.")).toBe(
      "Heirloom",
    );
    expect(dropTarget("Increases The Navigator drop rate.")).toBe(
      "The Navigator",
    );
    expect(dropTarget("Increases initial Finality's Auger drop rate.")).toBe(
      "Finality's Auger",
    );
  });

  it("ignores other dummy rewards", () => {
    expect(dropTarget("Essence of the Oversoul")).toBeUndefined();
    expect(dropTarget("Tenet of Death Reward Unlocked")).toBeUndefined();
  });
});

describe("recordReward", () => {
  const item = (
    hash: number,
    itemType: number,
    name = "",
    itemSubType = 0,
    collectibleHash: number | undefined = undefined,
  ) =>
    ({
      hash,
      itemType,
      itemSubType,
      collectibleHash,
      displayProperties: { name },
    }) as never;

  const items = {
    1: item(1, 1, "Bright Dust"),
    2: item(2, 20, "Increases initial Touch of Malice drop rate."),
    3: item(3, 19, "Desertwear", 20),
    4: item(4, 20, "Essence of the Oversoul"),
    5: item(5, 3, "Touch of Malice", 0, 50),
  };
  const gear = gearByName(items);

  it("sorts rewards from every step", () => {
    const record = {
      hash: 9,
      rewardItems: [{ itemHash: 3 }],
      intervalInfo: {
        intervalRewards: [
          { intervalRewardItems: [{ itemHash: 1 }] },
          { intervalRewardItems: [{ itemHash: 2 }] },
        ],
      },
    } as never;

    expect(recordReward(record, items, gear)).toEqual({
      hash: 9,
      kinds: ["shader", "droprate"],
      drops: [{ name: "Touch of Malice", item: 5 }],
      items: [3],
    });
  });

  it("skips a record with nothing sorted", () => {
    const record = {
      hash: 9,
      rewardItems: [{ itemHash: 1 }, { itemHash: 4 }],
    } as never;

    expect(recordReward(record, items, gear)).toBeUndefined();
  });
});
