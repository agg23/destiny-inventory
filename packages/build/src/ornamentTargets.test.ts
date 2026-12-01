import type { DestinyInventoryItemDefinition } from "bungie-api-ts/destiny2";
import { describe, expect, it } from "vitest";

import { buildOrnamentTargets } from "./ornamentTargets.ts";

const definition = (
  name: string,
  description = "",
  itemTypeDisplayName = "",
  plugCategoryIdentifier?: string,
): DestinyInventoryItemDefinition =>
  ({
    displayProperties: { name, description },
    itemTypeDisplayName,
    plug: plugCategoryIdentifier ? { plugCategoryIdentifier } : undefined,
  }) as DestinyInventoryItemDefinition;

const targets = (
  ornament: DestinyInventoryItemDefinition,
  ...names: string[]
) => {
  const gear = names.map((name, index) => [index + 1, definition(name)] as const);

  return buildOrnamentTargets(
    new Map([[10, new Set(gear.map(([hash]) => hash))]]),
    Object.fromEntries([...gear, [10, ornament]]),
  );
};

describe("ornament targets", () => {
  it("keeps versions of the only item offered by the sockets", () => {
    expect(
      targets(definition("Pocket Ace"), "Ace of Spades", "Ace of Spades"),
    ).toEqual([{ hash: 10, items: [1, 2] }]);
  });

  it.each([
    ["the Stag", "The Stag"],
    ["Insurmountable Skullfort", "An Insurmountable Skullfort"],
    ["Loreley Splendor", "Loreley Splendor Helm"],
    ["Doom Fang Pauldrons", "Doom Fang Pauldron"],
  ])("identifies %s in a shared socket", (named, name) => {
    const ornament = definition(
      "Ornament",
      `Equip this ornament to change the appearance of ${named}. Once unlocked, it applies account-wide.`,
    );

    expect(targets(ornament, "Other Exotic", name, name)).toEqual([
      { hash: 10, items: [2, 3] },
    ]);
  });

  it("prefers the full weapon name over the shorter variant", () => {
    const ornament = definition(
      "Alone, to Be Joined",
      "Equip this ornament to change the appearance of Drang (Baroque).",
    );

    expect(targets(ornament, "Drang", "Drang (Baroque)")).toEqual([
      { hash: 10, items: [2] },
    ]);
  });

  it("leaves an ambiguous target blank", () => {
    const ornament = definition(
      "Ornament",
      "Equip this ornament to change the appearance of Example.",
    );

    expect(targets(ornament, "Example Helmet", "Example Helm")).toEqual([]);
  });

  it("uses the armor slot for a universal ornament with a paired Exotic", () => {
    const ornament = definition(
      "Vintage Walker Gauntlets",
      "Equip this ornament with Dunemarchers to activate a unique visual effect.",
      "Titan Universal Ornament",
      "armor_skins_titan_arms",
    );

    expect(targets(ornament, "First Gauntlets", "Second Gauntlets")).toEqual([
      { hash: 10, label: "Eligible Legendary Titan gauntlets" },
    ]);
  });
});
