import type { DimItem } from "app/inventory/item-types";
import type { DimStore } from "app/inventory/store-types";
import { Show, type JSX } from "solid-js";

import { BungieImage } from "../BungieImage.tsx";
import { Check } from "../lib/zaidan/icons.tsx";
import { typeName } from "./ItemHead.tsx";

export const OrnamentItem = (props: {
  item: DimItem;
  itemHashes: number[];
  stores: DimStore[];
  icon?: JSX.Element;
}) => {
  const ownership = () => {
    const holding = props.stores.filter((store) =>
      store.items.some((item) => props.itemHashes.includes(item.hash)),
    );

    if (holding.some((store) => store.isVault)) {
      return "In Vault";
    }

    return holding.length > 0 ? "Owned" : undefined;
  };

  return (
    <div class="flex min-w-0 items-center gap-3">
      {props.icon ?? (
        <BungieImage
          path={props.item.icon}
          class="size-14 shrink-0 rounded-sm border border-foreground/30 object-cover"
        />
      )}
      <div class="min-w-0">
        <div class="text-sm leading-tight font-semibold wrap-anywhere">
          {props.item.name}
        </div>
        <div class="mt-0.5 text-xs text-muted-foreground">
          {typeName(props.item)}
        </div>
        <Show when={ownership()}>
          {(label) => (
            <div class="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
              <Check class="size-3.5 shrink-0 text-good" />
              {label()}
            </div>
          )}
        </Show>
      </div>
    </div>
  );
};
