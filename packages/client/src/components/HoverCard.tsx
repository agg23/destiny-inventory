import type { DimItem } from "app/inventory/item-types";
import { Show } from "solid-js";

import { useOrnamentTarget } from "../core/collections/ornaments.ts";
import type { Catalyst } from "../core/collections/types.ts";
import { verdictMode, type ModeVerdict } from "../core/items/arrivals.ts";
import { noteFor } from "../core/items/notes.ts";
import type { CardCost } from "../core/items/preview.ts";
import type { LoadResult } from "../core/profile/loadTypes.ts";
import { VERDICT_ROW } from "./card/AegisNote.tsx";
import { ItemDetails } from "./card/ItemDetails.tsx";
import { ItemHead } from "./card/ItemHead.tsx";
import { AnchoredPanel } from "./lib/AnchoredPanel.tsx";

interface Props {
  item: DimItem;
  against: DimItem | undefined;
  verdict: ModeVerdict | undefined;
  cursorX: number | undefined;
  rollWarning: boolean;
  notes: string[];
  cost: CardCost | undefined;
  catalyst: Catalyst | undefined;
  loaded: LoadResult | undefined;
}

const RivalNote = (props: { verdict: ModeVerdict }) => (
  <Show when={props.verdict.gains.length + props.verdict.losses.length > 0}>
    <div class="tooltip-body flex flex-col gap-1.5 text-xs">
      <b class="font-medium text-foreground">
        Compared to the best instance
        <Show when={verdictMode(props.verdict)}>
          {(mode) => <> in {mode()}</>}
        </Show>
      </b>
      <ul class="flex flex-col gap-1.5">
        <Show when={props.verdict.gains.length > 0}>
          <li class={VERDICT_ROW}>
            <span class="text-good">Has</span>
            <span>{props.verdict.gains.join(", ")}</span>
          </li>
        </Show>
        <Show when={props.verdict.losses.length > 0}>
          <li class={VERDICT_ROW}>
            <span class="text-destructive">Lacks</span>
            <span>{props.verdict.losses.join(", ")}</span>
          </li>
        </Show>
      </ul>
    </div>
  </Show>
);

export const HoverCard = (props: Props) => {
  const target = useOrnamentTarget(() => props.item, () => props.loaded);

  return (
    <AnchoredPanel class="item-tooltip hover-card" cursorX={props.cursorX}>
      <ItemHead
        item={props.item}
        hideIcon
        taggable
        notes={props.notes}
        cost={props.cost}
      />
      <Show when={target()}>
        {(fits) => (
          <div class="flex justify-between gap-3 border-b px-4 py-2 text-xs">
            <span class="shrink-0 text-muted-foreground">Applies to</span>
            <span class="min-w-0 text-right">{fits().name}</span>
          </div>
        )}
      </Show>
      <Show
        when={
          props.item.id !== "0" &&
          noteFor({ kind: "instance", targetId: props.item.id })
        }
      >
        {(note) => (
          <div class="tooltip-body">
            <p class="line-clamp-3 whitespace-pre-wrap wrap-anywhere">
              {note()}
            </p>
          </div>
        )}
      </Show>
      <Show when={props.verdict}>
        {(verdict) => <RivalNote verdict={verdict()} />}
      </Show>
      <ItemDetails
        item={props.item}
        against={props.against}
        hideRollWarning={!props.rollWarning}
        catalyst={props.catalyst}
      />
    </AnchoredPanel>
  );
};
