import type { DimItem } from "app/inventory/item-types";
import { DestinyItemSubType } from "bungie-api-ts/destiny2";
import { createMemo, createResource } from "solid-js";

import type { SlimOrnament } from "@dvm/defs-core";

import { fetchRecords, hasArtifact } from "../api/artifacts.ts";
import { cached } from "../api/cache.ts";
import { loadConfig } from "../api/config.ts";
import { defs } from "../profile/defs.ts";
import { fakeItems } from "../profile/fakeItems.ts";
import type { LoadResult } from "../profile/loadTypes.ts";

export const isOrnament = (hash: number): boolean =>
  defs()?.InventoryItem.getOptional(hash)?.itemSubType ===
  DestinyItemSubType.Ornament;

const ornamentTargets = cached(async () => {
  const { artifacts } = await loadConfig();
  const rows = hasArtifact(artifacts, "OrnamentTarget")
    ? await fetchRecords<SlimOrnament>(artifacts, "OrnamentTarget")
    : [];

  return new Map(rows.map((row) => [row.hash, row]));
});

export const useOrnamentTarget = (
  item: () => DimItem | undefined,
  load: () => LoadResult | undefined,
) => {
  const hash = createMemo(() => item()?.hash);

  const [target] = createResource(
    () => {
      const loaded = load();
      const ornament = hash();

      return loaded && ornament !== undefined && isOrnament(ornament)
        ? { loaded, ornament }
        : undefined;
    },
    async ({ loaded, ornament }) => {
      const row = (await ornamentTargets()).get(ornament);

      if (!row) {
        return undefined;
      }

      if ("label" in row) {
        return { ornament, name: row.label, item: undefined, itemHashes: [] };
      }

      const [first] = row.items;
      const base =
        first === undefined
          ? undefined
          : (await fakeItems(loaded, [first])).get(first);

      return base && {
        ornament,
        name: base.name,
        item: base,
        itemHashes: row.items,
      };
    },
  );

  return () => {
    const found = target.error ? undefined : target.latest;

    return found?.ornament === hash() ? found : undefined;
  };
};
