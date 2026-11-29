import type {
  DestinyInventoryItemDefinition,
  DestinyRecordDefinition,
} from "bungie-api-ts/destiny2";

export const REWARD_KINDS = [
  "emblem",
  "shader",
  "ship",
  "sparrow",
  "ghost",
  "gear",
  "droprate",
] as const;

export type RewardKind = (typeof REWARD_KINDS)[number];

export interface DropRate {
  name: string;
  item: number | undefined;
}

export interface SlimRecordReward {
  hash: number;
  kinds: RewardKind[];
  drops: DropRate[];
  items: number[];
}

// DestinyItemType
const ARMOR = 2;
const WEAPON = 3;
const EMBLEM = 14;
const DUMMY = 20;
const SHIP = 21;
const VEHICLE = 22;
const GHOST = 24;

// DestinyItemSubType
const SHADER = 20;

const KINDS: Record<number, RewardKind> = {
  [ARMOR]: "gear",
  [WEAPON]: "gear",
  [EMBLEM]: "emblem",
  [SHIP]: "ship",
  [VEHICLE]: "sparrow",
  [GHOST]: "ghost",
};

// Bungie words the drop rate rewards three ways
const DROP_RATE = [
  /^Increases (?:the )?initial drop rate for "(.+)"\.?$/,
  /^Increases initial chance for (.+) to drop\.?$/,
  /^Increases (?:initial )?(.+) drop rate\.?$/,
];

/** The exotic a drop rate reward names, from the reward's own name */
export const dropTarget = (name: string): string | undefined => {
  for (const pattern of DROP_RATE) {
    const match = pattern.exec(name.trim());

    if (match) {
      return match[1];
    }
  }

  return undefined;
};

const kindOf = (
  item: DestinyInventoryItemDefinition,
): RewardKind | undefined => {
  if (item.itemType === DUMMY) {
    return dropTarget(item.displayProperties.name) === undefined
      ? undefined
      : "droprate";
  }

  if (item.itemSubType === SHADER) {
    return "shader";
  }

  return KINDS[item.itemType];
};

/** Collectible weapon and armor hashes by name */
export const gearByName = (
  items: Record<number, DestinyInventoryItemDefinition>,
): Map<string, number> => {
  const named = new Map<string, number>();

  for (const item of Object.values(items)) {
    const name = item.displayProperties?.name;

    if (
      (item.itemType === ARMOR || item.itemType === WEAPON) &&
      item.collectibleHash !== undefined &&
      name &&
      !named.has(name)
    ) {
      named.set(name, item.hash);
    }
  }

  return named;
};

/** What a record pays out across every step, undefined when nothing is sorted */
export const recordReward = (
  record: DestinyRecordDefinition,
  items: Record<number, DestinyInventoryItemDefinition>,
  gear: Map<string, number>,
): SlimRecordReward | undefined => {
  const rewards = [
    ...(record.rewardItems ?? []),
    ...(record.intervalInfo?.intervalRewards ?? []).flatMap(
      (interval) => interval.intervalRewardItems,
    ),
  ].flatMap((reward) => {
    const item = items[reward.itemHash];

    return item ? [item] : [];
  });

  const kinds = [
    ...new Set(
      rewards.flatMap((item) => {
        const kind = kindOf(item);

        return kind ? [kind] : [];
      }),
    ),
  ];

  if (kinds.length === 0) {
    return undefined;
  }

  const drops = [
    ...new Set(
      rewards.flatMap((item) => {
        const target =
          item.itemType === DUMMY
            ? dropTarget(item.displayProperties.name)
            : undefined;

        return target ? [target] : [];
      }),
    ),
  ].map((name) => ({ name, item: gear.get(name) }));

  const tiled = [
    ...new Set(
      rewards.flatMap((item) => {
        const kind = kindOf(item);

        return kind === undefined || kind === "droprate" ? [] : [item.hash];
      }),
    ),
  ];

  return { hash: record.hash, kinds, drops, items: tiled };
};
