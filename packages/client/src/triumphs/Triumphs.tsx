import type { DimItem } from "app/inventory/item-types";
import { A } from "@solidjs/router";
import { createMemo, createResource, For, Show, type JSX } from "solid-js";

import { BungieImage } from "../components/BungieImage.tsx";
import { CategoryRail } from "../components/CategoryRail.tsx";
import { Heading } from "../components/Heading.tsx";
import { Checkbox } from "../components/lib/Checkbox.tsx";
import { cn } from "../components/lib/cn.ts";
import { Loading } from "../components/lib/Loading.tsx";
import { PickOne } from "../components/lib/PickOne.tsx";
import { SecretGlyph } from "../components/lib/SecretGlyph.tsx";
import { HEADING } from "../components/lib/text.ts";
import { RecordCard } from "../components/RecordCard.tsx";
import { useApp } from "../core/app/state.ts";
import { held } from "../core/held.ts";
import { trackPreview } from "../core/items/preview.ts";
import { builtFakes, fakeItems } from "../core/profile/fakeItems.ts";
import { useUrl } from "../core/router.ts";
import { recordRewards } from "../core/triumphs/recordRewards.ts";
import {
  categoryMatcher,
  categoryTerm,
  queryCategory,
  triumphFilter,
  withCategory,
} from "../core/triumphs/triumphSearch.ts";
import {
  leafCategories,
  leafTriumphs,
  triumphSections,
  type Triumph,
  type TriumphGroup,
  type TriumphLeaf,
} from "../core/triumphs/triumphs.ts";
import { itemEntryHref, TRIUMPH_TREES, type TriumphTree } from "../core/url.ts";

const TREE_LABELS: Record<TriumphTree, string> = {
  triumphs: "Triumphs",
  seals: "Seals",
};

const DropLink = (props: { name: string; item: DimItem | undefined }) => {
  const tracked = trackPreview(() => props.item);

  return (
    <Show
      when={props.item}
      fallback={<span class="text-exotic">{props.name}</span>}
    >
      {(item) => (
        <A
          href={itemEntryHref(item())}
          class="text-exotic hover:underline"
          onMouseEnter={tracked.onMouseEnter}
          onMouseMove={tracked.onMouseMove}
          onMouseLeave={tracked.onMouseLeave}
        >
          {props.name}
        </A>
      )}
    </Show>
  );
};

export const Triumphs = () => {
  const app = useApp();
  const url = useUrl();

  const tree = () => url.get("tree");
  const ready = createMemo(() => (app.loaded()?.session.support.size ?? 0) > 0);
  const sections = createMemo(() => (ready() ? triumphSections(tree()) : []));
  const groups = () => sections().flatMap((section) => section.groups);

  const character = () => app.active()?.id;

  const values = () => {
    const id = character();

    return (id === undefined ? undefined : app.loaded()?.variables[id]) ?? {};
  };

  const byLeaf = createMemo(() => {
    const id = character();
    const records =
      (id === undefined ? undefined : app.loaded()?.records[id]) ?? {};
    const built = new Map<TriumphLeaf, Triumph[]>();

    for (const group of groups()) {
      for (const leaf of group.leaves) {
        built.set(leaf, leafTriumphs(leaf, records));
      }
    }

    return built;
  });

  const tally = (leaves: TriumphLeaf[]) => {
    const triumphs = leaves.flatMap((leaf) => byLeaf().get(leaf) ?? []);

    return {
      done: triumphs.filter((triumph) => triumph.complete).length,
      total: triumphs.length,
    };
  };

  const countLabel = (leaves: TriumphLeaf[]): string => {
    const { done, total } = tally(leaves);

    return `${done}/${total}`;
  };

  const sealDone = (leaf: TriumphLeaf): boolean => {
    const { done, total } = tally([leaf]);

    return done === total;
  };

  const shownGroups = createMemo(
    () => groups().filter((group) => tally(group.leaves).total > 0),
    undefined,
    held<TriumphGroup>(),
  );

  const railSections = createMemo(() =>
    sections().map((section) => ({
      label: section.label,
      groups: section.groups.filter((group) => shownGroups().includes(group)),
    })),
  );

  const picked = createMemo(
    () =>
      shownGroups().find((group) => group.hash === url.get("node")) ??
      shownGroups()[0],
  );

  const typed = () => app.query().trim();

  const filterQuery = () => (app.previewQuery() ?? app.query()).trim();

  const pickedList = (): TriumphGroup[] => {
    const one = picked();

    if (filterQuery() === "") {
      return one ? [one] : [];
    }

    const test = categoryMatcher(filterQuery());

    if (test === undefined) {
      return [];
    }

    return shownGroups().filter((group) =>
      group.leaves.some((leaf) => (categories().get(leaf) ?? []).some(test)),
    );
  };

  const categories = createMemo(() => {
    const built = new Map<TriumphLeaf, string[]>();

    for (const section of sections()) {
      for (const group of section.groups) {
        for (const leaf of group.leaves) {
          built.set(leaf, leafCategories(section, group, leaf));
        }
      }
    }

    return built;
  });

  // Category names come from the defs, which aren't reactive
  const test = createMemo(() =>
    ready() ? triumphFilter(filterQuery()) : undefined,
  );

  const visible = (triumph: Triumph, leaf: TriumphLeaf): boolean => {
    if (url.get("incomplete") && triumph.complete) {
      return false;
    }

    return (
      filterQuery() === "" || !!test()?.(triumph, categories().get(leaf) ?? [])
    );
  };

  const blocks = createMemo(() => {
    const scope =
      filterQuery() === ""
        ? (picked()?.leaves ?? [])
        : shownGroups().flatMap((group) => group.leaves);

    return scope.filter((leaf) =>
      (byLeaf().get(leaf) ?? []).some((triumph) => visible(triumph, leaf)),
    );
  });

  const blockLabel = (leaf: TriumphLeaf): string => {
    const section = sections().find((one) =>
      one.groups.some((group) => group.leaves.includes(leaf)),
    );
    const group = section?.groups.find((one) => one.leaves.includes(leaf));

    if (
      filterQuery() === "" ||
      !section ||
      !group ||
      group.label === leaf.label
    ) {
      return leaf.label;
    }

    return group.category !== group.label
      ? `${section.label} · ${group.label} · ${leaf.label}`
      : `${group.label} · ${leaf.label}`;
  };

  const rewardHashes = (triumph: Triumph): number[] =>
    triumph.secret ? [] : (recordRewards().get(triumph.hash)?.items ?? []);

  const drops = (triumph: Triumph) =>
    triumph.secret ? [] : (recordRewards().get(triumph.hash)?.drops ?? []);

  const shownRewards = createMemo(
    () => [
      ...new Set(
        blocks().flatMap((leaf) =>
          (byLeaf().get(leaf) ?? [])
            .filter((triumph) => visible(triumph, leaf))
            .flatMap((triumph) => [
              ...rewardHashes(triumph),
              ...drops(triumph).flatMap((drop) =>
                drop.item === undefined ? [] : [drop.item],
              ),
            ]),
        ),
      ),
    ],
    undefined,
    held<number>(),
  );

  const [rewardItems] = createResource(
    () => {
      const loaded = app.loaded();
      const hashes = shownRewards();

      return loaded && hashes.length > 0 ? { loaded, hashes } : undefined;
    },
    ({ loaded, hashes }) => fakeItems(loaded, hashes),
    { initialValue: builtFakes(shownRewards()) },
  );

  const rewardTiles = (triumph: Triumph): DimItem[] =>
    rewardHashes(triumph).flatMap((hash) => {
      const item = rewardItems()?.get(hash);

      return item ? [item] : [];
    });

  const dropNote = (triumph: Triumph): JSX.Element | undefined => {
    const targets = drops(triumph);

    if (targets.length === 0) {
      return undefined;
    }

    return (
      <>
        Raises{" "}
        <For each={targets}>
          {(drop, index) => (
            <>
              {index() > 0 ? ", " : ""}
              <DropLink
                name={drop.name}
                item={
                  drop.item === undefined
                    ? undefined
                    : rewardItems()?.get(drop.item)
                }
              />
            </>
          )}
        </For>{" "}
        drop rate
      </>
    );
  };

  const totalLabel = (): string => {
    if (tree() === "seals") {
      const earned = shownGroups().filter((group) =>
        group.leaves.every(sealDone),
      ).length;

      return `${earned} of ${shownGroups().length} seals complete`;
    }

    const { done, total } = tally(
      shownGroups().flatMap((group) => group.leaves),
    );
    const score = app.loaded()?.triumphScore;
    const complete = `${done.toLocaleString()} of ${total.toLocaleString()} triumphs complete`;

    return score === undefined
      ? complete
      : `${complete} · ${score.toLocaleString()} points`;
  };

  return (
    <>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4">
        <PickOne
          value={tree()}
          options={TRIUMPH_TREES}
          label={(one) => TREE_LABELS[one]}
          onChange={(one) => url.push({ tree: one, node: undefined })}
        />
        <Checkbox
          checked={url.get("incomplete")}
          onChange={(incomplete) => url.replace({ incomplete })}
        >
          Hide completed
        </Checkbox>
        <Show when={ready()}>
          <span class="ml-auto text-muted-foreground tabular-nums">
            {totalLabel()}
          </span>
        </Show>
      </div>

      <Show when={ready()} fallback={<Loading label="Loading triumphs" />}>
        <div class="grid grid-cols-[var(--store-column)_minmax(0,1fr)] items-start gap-4 p-4">
          <CategoryRail
            sections={railSections()}
            picked={pickedList()}
            count={(group) => countLabel(group.leaves)}
            icon={(group) => (
              <Show when={group.leaves[0]?.badge}>
                {(badge) => (
                  <BungieImage
                    class="size-5 shrink-0"
                    path={
                      group.leaves.every(sealDone)
                        ? badge().earned
                        : badge().unearned
                    }
                  />
                )}
              </Show>
            )}
            onPick={(group) => {
              url.push({ node: group?.hash });

              if (typed() === "") {
                return;
              }

              const own =
                group !== undefined &&
                queryCategory(typed())?.toLowerCase() ===
                  categoryTerm(group.category);

              app.onQuery(
                withCategory(typed(), own ? undefined : group?.category),
              );
            }}
          />

          <section>
            <Show
              when={blocks().length > 0}
              fallback={
                <>
                  <h3 class={`${HEADING} mb-1.5`}>
                    {typed() === "" ? picked()?.label : `Matching "${typed()}"`}
                  </h3>
                  <p class="text-muted-foreground">
                    Nothing matches that filter.
                  </p>
                </>
              }
            >
              <For each={blocks()}>
                {(leaf, index) => {
                  const shown = createMemo(
                    () =>
                      (byLeaf().get(leaf) ?? []).filter((triumph) =>
                        visible(triumph, leaf),
                      ),
                    undefined,
                    held<Triumph>(),
                  );

                  return (
                    <>
                      <div
                        class={cn(
                          "mb-1.5 flex items-center gap-3",
                          index() > 0 && "mt-6",
                        )}
                      >
                        <Show when={leaf.badge}>
                          {(badge) => (
                            <BungieImage
                              class="size-16 shrink-0"
                              path={
                                sealDone(leaf)
                                  ? badge().earned
                                  : badge().unearned
                              }
                            />
                          )}
                        </Show>
                        <div class="flex flex-col gap-0.5">
                          <Heading as="h3" note={countLabel([leaf])}>
                            {blockLabel(leaf)}
                          </Heading>
                          <Show when={leaf.title}>
                            {(title) => (
                              <p class="text-muted-foreground">
                                Title: {title()}
                              </p>
                            )}
                          </Show>
                        </div>
                      </div>
                      <div class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-3">
                        <For each={shown()}>
                          {(triumph) => (
                            <RecordCard
                              name={triumph.name}
                              description={triumph.description}
                              progress={triumph.progress}
                              goal={triumph.goal}
                              complete={triumph.complete}
                              redeemed={triumph.redeemed}
                              values={values()}
                              icon={
                                <BungieImage
                                  class="size-8 shrink-0"
                                  path={triumph.icon}
                                  lazy
                                  fallback={
                                    <SecretGlyph class="size-8 shrink-0" />
                                  }
                                />
                              }
                              note={dropNote(triumph)}
                              rewards={rewardTiles(triumph)}
                              points={triumph.points}
                              step={
                                triumph.step === undefined
                                  ? undefined
                                  : `Step ${triumph.step} of ${triumph.steps}`
                              }
                              objectives={triumph.objectives}
                            />
                          )}
                        </For>
                      </div>
                    </>
                  );
                }}
              </For>
            </Show>
          </section>
        </div>
      </Show>
    </>
  );
};
