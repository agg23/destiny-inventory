import * as DialogPrimitive from "@kobalte/core/dialog";
import { createMemo, createSignal, For, Show } from "solid-js";

import { useApp } from "../core/app/state.ts";
import { guest } from "../core/profile/guest.ts";
import { useUrl } from "../core/router.ts";
import { plural } from "../core/text.ts";
import { showToast } from "../core/toast.ts";
import {
  planTrash,
  TRASH_CATEGORIES,
  trashFor,
  trashQueue,
  type TrashPhase,
} from "../core/trash/trashPlan.ts";
import {
  nextTrash,
  startTrash,
  stopTrash,
  trashPaused,
  trashRun,
  trashStopping,
} from "../core/trash/trashRun.ts";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import { ItemTile } from "./ItemTile.tsx";
import { Checkbox } from "./lib/Checkbox.tsx";
import { IconButton } from "./lib/IconButton.tsx";
import { Objective } from "./lib/Progress.tsx";
import { HEADING, TILE_GRID } from "./lib/text.ts";
import {
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./lib/zaidan/alert-dialog.tsx";
import { Button } from "./lib/zaidan/button.tsx";
import { Dialog, DialogOverlay, DialogPortal } from "./lib/zaidan/dialog.tsx";
import { X } from "./lib/zaidan/icons.tsx";
import { NameCounts } from "./NameCounts.tsx";

const PHASE_LABELS: Record<TrashPhase, string> = {
  evacuating: "Clearing the slot",
  feeding: "Loading junk",
  waiting: "Dismantle these in game",
  done: "Done",
  restoring: "Putting things back",
};

export const TrashSheet = () => {
  const app = useApp();
  const url = useUrl();

  const dry = () => url.get("dry");

  const slots = createMemo(() => {
    const table = app.loaded()?.buckets;

    return TRASH_CATEGORIES.flatMap(
      (category) => table?.byCategory[category] ?? [],
    );
  });

  const counts = createMemo(() => {
    const character = app.active();
    const stores = app.stores();

    return new Map(
      slots().map((bucket) => [
        bucket.hash,
        character ? trashFor(stores, character, bucket.hash).length : 0,
      ]),
    );
  });

  const inGame = () => app.playing() === app.active()?.id;

  const ready = () =>
    app.active() !== undefined &&
    guest() === undefined &&
    trashRun() === undefined &&
    (dry() || inGame());

  const [confirming, setConfirming] = createSignal<number | undefined>(
    undefined,
  );

  const plan = createMemo(() => {
    const bucketHash = confirming();
    const character = app.active();

    return bucketHash === undefined || !character
      ? undefined
      : planTrash(app.stores(), character, bucketHash);
  });

  const onStart = () => {
    const bucketHash = confirming();
    const character = app.active();

    setConfirming(undefined);

    if (bucketHash === undefined || !character) {
      return;
    }

    const error = startTrash(character, bucketHash, dry());

    if (error) {
      showToast(error, "danger");
    }
  };

  const live = () => {
    const held = trashRun();

    return held && !held.interrupted ? held : undefined;
  };

  const character = () =>
    app.stores().find((store) => store.id === live()?.characterId);

  const fed = createMemo(() => {
    const items = new Map(
      app
        .stores()
        .flatMap((store) => store.items)
        .map((item) => [item.id, item]),
    );

    return (live()?.fed ?? []).flatMap((one) => {
      const item = items.get(one.instanceId);

      return item ? [item] : [];
    });
  });

  const progress = () => {
    const held = live();
    const owner = character();

    if (!held || !owner) {
      return { done: 0, total: 0 };
    }

    const done = held.dismantled.length;

    return {
      done,
      total:
        done + held.fed.length + trashQueue(held, app.stores(), owner).length,
    };
  };

  const status = () => {
    const held = live();

    if (!held) {
      return "";
    }

    if (app.moving()) {
      return app.moving();
    }

    if (trashPaused()) {
      return `Paused · ${character()?.className ?? "Character"} isn't in game`;
    }

    return PHASE_LABELS[held.phase];
  };

  return (
    <Dialog
      open={url.get("trash")}
      onOpenChange={(open) => {
        if (!open) {
          url.replace({ trash: false });
        }
      }}
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          class="fixed top-(--header-h,49px) left-1/2 z-50 flex max-h-[calc(100vh-var(--header-h,49px)-1rem)] w-[min(56rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-y-auto rounded-b-lg border border-t-0 bg-card shadow-[0_12px_30px_#0009] outline-none"
        >
          <div class="flex items-center gap-4 border-b px-4 py-2">
            <DialogPrimitive.Title class={`${HEADING} mr-auto`}>
              Trash items
            </DialogPrimitive.Title>
            <Checkbox
              checked={dry()}
              disabled={trashRun() !== undefined}
              onChange={(dry) => url.replace({ dry })}
            >
              Dry run
            </Checkbox>
            <IconButton
              type="button"
              size="icon-xs"
              label="Close"
              onClick={() => url.replace({ trash: false })}
            >
              <X />
            </IconButton>
          </div>

          <ConfirmDialog
            value={plan()}
            onClose={() => setConfirming(undefined)}
            action="Start"
            disabled={plan()?.blocked !== undefined}
            onAction={onStart}
          >
            {(held) => (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle>
                    Trash {plural(held().trash.length, "item")}?
                  </AlertDialogTitle>
                  <AlertDialogDescription>
                    {[
                      app.loaded()?.buckets.byHash[confirming()!]?.name,
                      app.active()?.className,
                      dry() ? "Dry run" : "",
                    ]
                      .filter((part) => part)
                      .join(" · ")}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div class="flex flex-col gap-1.5 text-sm">
                  <span class="text-muted-foreground">To dismantle</span>
                  <NameCounts
                    items={held().trash}
                    class="max-h-40 overflow-y-auto"
                  />
                </div>
                <Show when={held().blocked}>
                  {(reason) => <p class="text-sm text-destructive">{reason()}</p>}
                </Show>
              </>
            )}
          </ConfirmDialog>

          <Show
            when={live()}
            fallback={
              <div class="flex flex-col gap-2 px-4 pt-3 pb-4">
                <div class="flex flex-wrap gap-2">
                  <For each={slots()}>
                    {(bucket) => (
                      <Button
                        variant="outline"
                        disabled={!ready() || counts().get(bucket.hash) === 0}
                        onClick={() => setConfirming(bucket.hash)}
                      >
                        {bucket.name}
                        <span class="text-muted-foreground tabular-nums">
                          {counts().get(bucket.hash)}
                        </span>
                      </Button>
                    )}
                  </For>
                </div>

                <Show
                  when={
                    !dry() && !inGame() && app.active() && guest() === undefined
                  }
                >
                  <p class="text-muted-foreground">
                    The expected character ({app.active()?.className}) isn't in game. You must open the game to start dismantling.
                  </p>
                </Show>
              </div>
            }
          >
            {(held) => (
              <div class="flex flex-col gap-3 px-4 pt-3 pb-4">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <h2 class={HEADING}>
                    {app.loaded()?.buckets.byHash[held().bucketHash]?.name}
                  </h2>
                  <span class="text-muted-foreground">{status()}</span>
                  <span class="ml-auto flex gap-2">
                    <Button
                      size="sm"
                      disabled={
                        app.moving() !== undefined ||
                        held().phase !== "waiting" ||
                        trashPaused()
                      }
                      onClick={() => void nextTrash()}
                    >
                      Begin next batch
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={trashStopping() || held().phase === "restoring"}
                      onClick={() => void stopTrash()}
                    >
                      Stop
                    </Button>
                  </span>
                </div>

                <Objective
                  label="Dismantled"
                  progress={progress().done}
                  goal={progress().total}
                  class="max-w-md"
                />

                <div class={TILE_GRID}>
                  <For each={fed()}>{(item) => <ItemTile item={item} />}</For>
                </div>
              </div>
            )}
          </Show>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
};
