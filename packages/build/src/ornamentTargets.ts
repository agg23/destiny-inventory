import type { DestinyInventoryItemDefinition } from "bungie-api-ts/destiny2";

import type { SlimOrnament } from "@dvm/defs-core";

const UNIVERSAL_SLOT = /^armor_skins_(titan|hunter|warlock)_(head|arms|chest|legs|class)$/;
const SLOT_NAMES: Record<string, string> = {
  head: "helmets",
  arms: "gauntlets",
  chest: "chest armor",
  legs: "leg armor",
  class: "class items",
};

const normalize = (name: string): string =>
  name.toLowerCase().replace(/^(?:a|an|the) /, "").trim();

export const buildOrnamentTargets = (
  fits: ReadonlyMap<number, ReadonlySet<number>>,
  items: Record<number, DestinyInventoryItemDefinition>,
): SlimOrnament[] =>
  [...fits].flatMap(([hash, targets]): SlimOrnament[] => {
    const ornament = items[hash];

    if (ornament?.itemTypeDisplayName?.endsWith(" Universal Ornament")) {
      const [, owner, slot] =
        ornament.plug?.plugCategoryIdentifier.match(UNIVERSAL_SLOT) ?? [];
      const gear = slot && SLOT_NAMES[slot];

      if (owner && gear) {
        const className = `${owner.charAt(0).toUpperCase()}${owner.slice(1)}`;

        return [{ hash, label: `Eligible Legendary ${className} ${gear}` }];
      }
    }

    const byName = new Map<string, number[]>();

    for (const target of targets) {
      const name = items[target]?.displayProperties.name;

      if (name) {
        const versions = byName.get(name) ?? [];

        versions.push(target);
        byName.set(name, versions);
      }
    }

    if (byName.size === 1) {
      return [{ hash, items: [...byName.values()][0]! }];
    }

    // Shared cosmetic sockets include other pieces in the same slot. The
    // description names the intended gear, sometimes with different wording.
    const named = ornament?.displayProperties.description.match(
      /\bappearance of (?:your )?(.+?)(?:\.\s|\.$|$)/i,
    )?.[1];

    if (!named) {
      return [];
    }

    const name = normalize(named);
    const names = [...byName.keys()];
    const exact = names.filter((key) => normalize(key) === name);
    const matching =
      exact.length > 0
        ? exact
        : names.filter((key) => {
            const candidate = normalize(key);

            return candidate.startsWith(`${name} `) || `${candidate}s` === name;
          });

    return matching.length === 1
      ? [{ hash, items: byName.get(matching[0]!)! }]
      : [];
  });
