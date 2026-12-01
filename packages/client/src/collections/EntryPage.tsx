import type { DimItem } from "app/inventory/item-types";
import { getItemKillTrackerInfo } from "app/utils/item-utils";
import { A, useNavigate, useParams } from "@solidjs/router";
import { createMemo, createResource, For, Show, type JSX } from "solid-js";

import { BackButton } from "../components/BackButton.tsx";
import { ItemDetails } from "../components/card/ItemDetails.tsx";
import { ItemHead } from "../components/card/ItemHead.tsx";
import { OrnamentItem } from "../components/card/OrnamentItem.tsx";
import { ItemTile } from "../components/ItemTile.tsx";
import { Loading } from "../components/lib/Loading.tsx";
import { HEADING } from "../components/lib/text.ts";
import { Button } from "../components/lib/zaidan/button.tsx";
import { NoteEditor } from "../components/NoteEditor.tsx";
import { BUNGIE } from "../core/api/bungie.ts";
import { useApp } from "../core/app/state.ts";
import { collectionFilter } from "../core/collections/collectionSearch.ts";
import { cosmeticEntry, entryForHash } from "../core/collections/collections.ts";
import { useOrnamentTarget } from "../core/collections/ornaments.ts";
import { sourceLabel } from "../core/collections/ownership.ts";
import {
  CLASSES,
  isArmorRailTerm,
  isRailTerm,
  queryPicks,
  termValue,
  withClass,
  withTerms,
} from "../core/collections/terms.ts";
import type { Cosmetic, Entry } from "../core/collections/types.ts";
import { defs } from "../core/profile/defs.ts";
import { fakeItems } from "../core/profile/fakeItems.ts";
import { useUrl } from "../core/router.ts";
import {
  collectionsHref,
  itemEntryHref,
  lightGgHref,
  vaultHref,
} from "../core/url.ts";
import { useCollectionData } from "./shared/collectionData.ts";

const KILL_LABELS: Record<string, string> = {
  pve: "PvE",
  pvp: "PvP",
  gambit: "Gambit",
};

const vaultQuery = (entry: Entry | Cosmetic): string => {
  const query = `name:"${entry.name}" is:${entry.rarity.toLowerCase()}`;

  return entry.kind === "armor" ? withClass(query, entry.classType) : query;
};

const Block = (props: { title: string; children: JSX.Element }) => (
  <div class="flex flex-col gap-2">
    <h4 class={HEADING}>{props.title}</h4>
    {props.children}
  </div>
);

const Copies = (props: { entry: Entry | Cosmetic; copies: DimItem[] }) => {
  const navigate = useNavigate();

  return (
    <Show when={props.copies.length > 0}>
      <Block title="Your copies">
        <div class="grid grid-cols-[repeat(auto-fill,minmax(var(--tile),max-content))] gap-1.5">
          <For each={props.copies}>
            {(copy) => (
              <div class="flex flex-col gap-1">
                <ItemTile
                  item={copy}
                  onSelect={() =>
                    navigate(vaultHref(vaultQuery(props.entry), copy.id))
                  }
                />
                <Show when={getItemKillTrackerInfo(copy)}>
                  {(tracker) => (
                    <span class="text-xs text-muted-foreground">
                      {tracker().count.toLocaleString()}{" "}
                      {KILL_LABELS[tracker().type]}
                    </span>
                  )}
                </Show>
              </div>
            )}
          </For>
        </div>
      </Block>
    </Show>
  );
};

export const EntryPage = () => {
  const app = useApp();
  const params = useParams();
  const navigate = useNavigate();
  const url = useUrl();
  const data = useCollectionData();

  const indexed = createMemo(() => {
    const index = data.index();

    return index ? entryForHash(index, Number(params.hash)) : undefined;
  });

  const [standIn] = createResource(
    () => {
      const loaded = app.loaded();
      const index = data.index();

      return loaded && index && !indexed()
        ? { loaded, index, hash: Number(params.hash) }
        : undefined;
    },
    async ({ loaded, index, hash }) => {
      const item = (await fakeItems(loaded, [hash])).get(hash);

      return item ? cosmeticEntry(index, item) : undefined;
    },
  );

  const entry = () => {
    const found = indexed();

    if (found) {
      return found;
    }

    const cosmetic = standIn.latest;

    return cosmetic?.newestItemHash === Number(params.hash)
      ? cosmetic
      : undefined;
  };

  const [versions] = createResource(
    () => {
      const loaded = app.loaded();
      const found = entry();

      return loaded && found ? { loaded, found } : undefined;
    },
    ({ loaded, found }) => fakeItems(loaded, found.itemHashes),
  );

  const newest = () => {
    const found = entry();

    return found ? versions.latest?.get(found.newestItemHash) : undefined;
  };

  const target = useOrnamentTarget(newest, app.loaded);

  const setKey = () => {
    const found = entry();

    return found?.kind === "armor" ? found.setKey : undefined;
  };

  const screenshot = () => {
    const found = entry();
    const table = defs();

    // Defs only hold these items once fakeItems materializes them
    if (!found || !table || !versions.latest) {
      return undefined;
    }

    const path = [found.newestItemHash, ...found.itemHashes]
      .map((hash) => table.InventoryItem.getOptional(hash)?.screenshot)
      .find((one) => !!one);

    return path ? `${BUNGIE}${path}` : undefined;
  };

  const versionCollected = (collectibleHash: number): boolean | undefined =>
    data.acquired.latest?.has(collectibleHash);

  const back = () => {
    const viewed = entry();
    const found = viewed?.kind === "cosmetic" ? undefined : viewed;
    const kind = found?.kind ?? url.get("kind");
    const by = url.get("by");
    const index = data.index();
    const railTerm = kind === "weapon" ? isRailTerm : isArmorRailTerm;
    const asked = url.get("q");
    // Opened from the vault on another class's piece
    const query =
      found?.kind === "armor" &&
      found.classType !== data.lastPlayedClass() &&
      termValue(asked, "is", CLASSES) === undefined
        ? withClass(asked, found.classType)
        : asked;

    const groups = (
      (kind === "weapon" ? index?.sections[by] : index?.armorSections) ?? []
    ).flatMap((section) => section.groups);
    const holding = groups.filter(
      (group) => found && group.entries.includes(found),
    );
    const group = holding.find((one) => queryPicks(query, one)) ?? holding[0];
    const terms = group?.terms ?? [];
    const scoped = withTerms(query, railTerm, terms);
    const tested =
      found?.kind === "armor"
        ? withClass(scoped, data.lastPlayedClass())
        : scoped;
    const shown =
      !found || !index || collectionFilter(index, kind, tested, data)(found);
    const className = termValue(query, "is", CLASSES);

    navigate(
      collectionsHref("/collections", {
        kind,
        by,
        layout: url.get("layout"),
        q: shown
          ? scoped
          : [...terms, ...(className ? [`is:${className}`] : [])].join(" "),
      }),
    );
  };

  return (
    <div class="flex flex-col gap-3 p-4">
      <BackButton onClick={back}>All collections</BackButton>

      <Show
        when={entry()}
        fallback={
          <Show
            when={data.index() && !standIn.loading}
            fallback={
              <Loading label="Loading collections" />
            }
          >
            <p class="text-muted-foreground">Unknown item</p>
          </Show>
        }
      >
        {(found) => (
          <div class="weapon-page flex flex-wrap items-start gap-6">
            <Show when={newest()}>
              {(item) => (
                <div class="item-tooltip">
                  <ItemHead item={item()} hideIcon />
                  <ItemDetails
                    item={item()}
                    allPerks
                    hideRollWarning
                    catalyst={data.catalyst(found())}
                  />
                </div>
              )}
            </Show>

            <div class="flex min-w-80 flex-1 flex-wrap items-start gap-6">
              <div class="flex min-w-80 flex-1 flex-col gap-6">
                <Block
                  title={
                    found().collectibleHashes.length > 1
                      ? "Versions"
                      : "Collection"
                  }
                >
                  <ul class="flex flex-col gap-1.5">
                    <For each={found().collectibleHashes}>
                      {(collectibleHash) => {
                        const collectible = () =>
                          data.index()?.collectibles[collectibleHash];
                        const item = () =>
                          versions.latest?.get(collectible()?.itemHash ?? 0);

                        return (
                          <li class="flex items-center gap-2">
                            <Show
                              when={item()}
                              fallback={<span class="item-tile small nested" />}
                            >
                              {(version) => (
                                <ItemTile item={version()} badges={false} />
                              )}
                            </Show>
                            <div>
                              <div
                                classList={{
                                  "text-muted-foreground":
                                    versionCollected(collectibleHash) === false,
                                }}
                              >
                                {versionCollected(collectibleHash) === undefined
                                  ? ""
                                  : versionCollected(collectibleHash)
                                  ? "Collected"
                                  : "Not collected"}
                              </div>
                              <div class="text-xs text-muted-foreground">
                                {sourceLabel(collectible()?.sourceString ?? "")}
                              </div>
                            </div>
                          </li>
                        );
                      }}
                    </For>
                  </ul>
                </Block>

                <Show when={target()}>
                  {(fits) => (
                    <Show
                      when={fits().item}
                      fallback={
                        <p class="text-sm text-muted-foreground">{fits().name}</p>
                      }
                    >
                      {(base) => (
                        <A
                          class="w-fit max-w-full rounded-md bg-muted/50 p-2.5 ring-1 ring-foreground/10 hover:bg-muted"
                          href={itemEntryHref(base())}
                        >
                          <OrnamentItem
                            item={base()}
                            itemHashes={fits().itemHashes}
                            stores={app.stores()}
                            icon={<ItemTile item={base()} badges={false} />}
                          />
                        </A>
                      )}
                    </Show>
                  )}
                </Show>

                <Copies entry={found()} copies={data.copiesOf(found())} />

                <Block title={setKey() ? "Set notes" : "Notes"}>
                  <Show
                    when={setKey()}
                    fallback={
                      <NoteEditor
                        target={{ kind: "item", targetId: found().key }}
                      />
                    }
                  >
                    {(key) => (
                      <NoteEditor target={{ kind: "set", targetId: key() }} />
                    )}
                  </Show>
                </Block>

                <div class="flex gap-2">
                  <Show
                    when={data.copiesOf(found()).length > 0}
                    fallback={
                      <Button size="sm" variant="outline" disabled>
                        Show in vault
                      </Button>
                    }
                  >
                    <Button
                      as={A}
                      size="sm"
                      variant="outline"
                      href={vaultHref(vaultQuery(found()), undefined)}
                    >
                      Show in vault
                    </Button>
                  </Show>
                  <Button
                    as="a"
                    size="sm"
                    variant="outline"
                    href={lightGgHref(found().newestItemHash)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Show on light.gg
                  </Button>
                </div>
              </div>

              <Show when={screenshot()}>
                {(src) => (
                  <img
                    class="aspect-video min-w-80 max-w-2xl flex-1 rounded-md bg-muted object-cover"
                    src={src()}
                    alt=""
                  />
                )}
              </Show>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
};
