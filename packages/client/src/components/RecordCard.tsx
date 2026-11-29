import type { DimItem } from "app/inventory/item-types";
import { useNavigate } from "@solidjs/router";
import { For, Show, type JSX } from "solid-js";

import { readable } from "../core/activities/activities.ts";
import { plural } from "../core/text.ts";
import { itemEntryHref } from "../core/url.ts";
import { ItemTile } from "./ItemTile.tsx";
import { Objective, Progress } from "./lib/Progress.tsx";
import { CARD } from "./lib/text.ts";

interface Props {
  name: string;
  description: string;
  progress: number;
  goal: number;
  complete: boolean;
  redeemed: boolean;
  values: Record<number, number>;
  objectives?: { label: string; progress: number; goal: number }[];
  icon?: JSX.Element;
  note?: JSX.Element;
  rewards?: DimItem[];
  step?: string;
  points?: number;
}

/** A challenge or triumph with its progress */
export const RecordCard = (props: Props) => {
  const navigate = useNavigate();
  const detailed = () => (props.objectives?.length ?? 0) > 1;

  return (
    <div class={CARD} classList={{ "opacity-55": props.redeemed }}>
      <div class="flex items-center gap-2">
        {props.icon}
        <span class="min-w-0 flex-1 font-medium">{props.name}</span>
        <Show
          when={props.complete}
          fallback={
            <Show when={!detailed() && props.goal > 0}>
              <span class="whitespace-nowrap tabular-nums">
                {props.progress.toLocaleString()} /{" "}
                {props.goal.toLocaleString()}
              </span>
            </Show>
          }
        >
          <span class="whitespace-nowrap text-good">
            {props.redeemed ? "Claimed" : "Complete"}
          </span>
        </Show>
      </div>
      {/* Reserves two lines to keep the bars aligned */}
      <p
        class="line-clamp-2 min-h-[2lh] text-xs text-muted-foreground"
        title={readable(props.description, props.values)}
      >
        {readable(props.description, props.values)}
      </p>
      <Show when={props.note}>
        {(note) => <p class="text-xs">{note()}</p>}
      </Show>
      <Show when={(props.rewards?.length ?? 0) > 0}>
        <div class="flex flex-wrap gap-1">
          <For each={props.rewards}>
            {(item) => (
              <ItemTile
                item={item}
                onSelect={() => navigate(itemEntryHref(item))}
              />
            )}
          </For>
        </div>
      </Show>
      <Show
        when={detailed()}
        fallback={
          <Progress
            class="mt-auto"
            value={props.progress / Math.max(1, props.goal)}
          />
        }
      >
        <ul class="mt-auto flex flex-col gap-1.5 text-xs">
          <For each={props.objectives}>
            {(objective) => (
              <li>
                <Objective
                  label={objective.label}
                  progress={objective.progress}
                  goal={objective.goal}
                />
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.step !== undefined || props.points !== undefined}>
        <div class="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>{props.step}</span>
          {props.points === undefined ? undefined : (
            <span>{plural(props.points, "point")}</span>
          )}
        </div>
      </Show>
    </div>
  );
};
