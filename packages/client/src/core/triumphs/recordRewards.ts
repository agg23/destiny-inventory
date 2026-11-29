import { createSignal } from "solid-js";

import type { SlimRecordReward } from "@dvm/defs-core";

import { fetchRecords } from "../api/artifacts.ts";
import { cached } from "../api/cache.ts";
import { loadConfig } from "../api/config.ts";

const [table, setTable] = createSignal<
  Map<number, SlimRecordReward> | undefined
>(undefined);

const EMPTY = new Map<number, SlimRecordReward>();

const load = cached(async () => {
  const { artifacts } = await loadConfig();
  const rows = await fetchRecords<SlimRecordReward>(artifacts, "RecordReward");

  setTable(new Map(rows.map((row) => [row.hash, row])));
});

/** Reward kinds and drop rate targets by record hash, empty until fetched */
export const recordRewards = (): Map<number, SlimRecordReward> => {
  const loaded = table();

  if (!loaded) {
    void load().catch(() => setTable(EMPTY));

    return EMPTY;
  }

  return loaded;
};
