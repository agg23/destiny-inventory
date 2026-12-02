import { useNavigate } from "@solidjs/router";
import type { DimItem } from "app/inventory/item-types";
import {
  createEffect,
  createMemo,
  createResource,
  For,
  on,
  Show,
} from "solid-js";

import { useCollectionData } from "../collections/shared/collectionData.ts";
import { CharacterPicker } from "../components/CharacterPicker.tsx";
import { Heading } from "../components/Heading.tsx";
import { TableCell, TableRow } from "../components/lib/zaidan/table.tsx";
import { NumCell } from "../components/NumCell.tsx";
import { RAIL } from "../components/rail/Rail.tsx";
import { TableSection } from "../components/TableSection.tsx";
import { useApp } from "../core/app/state.ts";
import { useClock } from "../core/clock.ts";
import {
  builtTiles,
  vendorTiles,
  type VendorTile,
} from "../core/profile/fakeItems.ts";
import { railCollapsed } from "../core/rail.ts";
import { plural } from "../core/text.ts";
import { MINUTE } from "../core/time.ts";
import {
  orderPayouts,
  seasonalChallenges,
  type ChallengeGroup,
  type OrderPayout,
} from "../core/todo/challenges.ts";
import {
  activeOrders,
  orderLedger,
  type Claimed,
  type Order,
} from "../core/todo/orders.ts";
import { fetchVendorState, lastVendorFetch } from "../core/todo/vendorFetch.ts";
import { xurPresent } from "../core/todo/reset.ts";
import {
  priorityOffers,
  rankResets,
  readVendors,
  vendorDef,
} from "../core/todo/vendors.ts";
import type {
  Priority,
  RankReset,
  VendorState,
  Watch,
} from "../core/todo/vendorTypes.ts";
import { WATCHED } from "../core/todo/watched.ts";
import { itemEntryHref } from "../core/url.ts";
import { Challenges } from "./shared/Challenges.tsx";
import { held } from "../core/held.ts";
import { ClaimedLog, OrderCard } from "./shared/Orders.tsx";
import { deadlines, Resets, type Deadline } from "./shared/Resets.tsx";
import {
  IdleVendors,
  VendorPlaceholder,
  VendorSection,
} from "./shared/Vendors.tsx";

const hasStock = (vendor: VendorState): boolean =>
  vendor.slots.length > 0 || vendor.offers.length > 0 || vendor.rows.length > 0;

export const Todo = () => {
  const app = useApp();
  const navigate = useNavigate();
  const now = useClock();
  const settled = createMemo(() => Math.floor(now() / MINUTE) * MINUTE);

  const values = () => {
    const character = app.active()?.id;

    return (
      (character === undefined
        ? undefined
        : app.loaded()?.variables[character]) ?? {}
    );
  };

  const orders = createMemo(
    () =>
      activeOrders(
        app.stores().filter((store) => store.id === app.active()?.id),
        settled(),
      ),
    undefined,
    held<Order>(),
  );
  const resets = createMemo(
    () => deadlines(now()),
    undefined,
    held<Deadline>(),
  );
  const log = createMemo(() => orderLedger().log, undefined, held<Claimed>());
  const challenges = createMemo(
    () => {
      const loaded = app.loaded();

      // The challenge list is in the defs, blank cards in the usual counts
      if (!loaded?.session.support.size) {
        return (["daily", "weekly"] as const).map((period) => ({
          period,
          challenges: Array.from(
            { length: period === "daily" ? 3 : 4 },
            (_, at) => ({
              hash: at,
              name: "\u00a0",
              description: "",
              progress: 0,
              goal: 0,
              complete: false,
              redeemed: false,
            }),
          ),
        }));
      }

      return seasonalChallenges(loaded.records, app.active()?.id);
    },
    undefined,
    held<ChallengeGroup>(),
  );
  const payouts = createMemo(
    () => {
      const loaded = app.loaded();
      const character = app.active()?.id;

      // Names need defs, the counts don't
      if (!loaded?.session.support.size) {
        const counts =
          character === undefined
            ? {}
            : (loaded?.orderRewards[character] ?? {});

        return Object.entries(counts).flatMap(([hash, waiting]) =>
          waiting > 0
            ? [{ itemHash: Number(hash), name: "\u00a0", waiting }]
            : [],
        );
      }

      return orderPayouts(loaded.orderRewards, character).filter(
        (one) => one.waiting > 0,
      );
    },
    undefined,
    held<OrderPayout>(),
  );

  const character = createMemo(() => app.active()?.id);

  const [vendors, { refetch: refetchVendors }] = createResource(
    character,
    (id) => {
      // Set whenever there's a character
      const loaded = app.loaded()!;

      return fetchVendorState(
        loaded.session.membership,
        id,
        loaded.stores
          .filter((store) => !store.isVault)
          .map((store) => ({ id: store.id, classType: store.classType })),
      );
    },
    { initialValue: lastVendorFetch(app.active()?.id) },
  );

  createEffect(
    on(
      app.loaded,
      () => {
        // Refetching mid-boot drops the fetch in flight
        if (!vendors.loading) {
          void refetchVendors();
        }
      },
      { defer: true },
    ),
  );

  const stock = createMemo(
    () => {
      const fetched = vendors();

      return fetched === undefined
        ? []
        : readVendors(
            fetched.response,
            fetched.items,
            app.loaded()?.variables[fetched.character] ?? {},
            app.stores().find((store) => store.id === fetched.character)
              ?.items ?? [],
            fetched.ornaments,
          );
    },
    undefined,
    held<VendorState>(),
  );
  const waiting = createMemo(
    () =>
      stock().length === 0 &&
      (vendors.loading || !app.loaded()?.session.support.size),
  );
  const pending = createMemo(
    () => {
      const named = !!app.loaded()?.session.support.size;

      return WATCHED.filter(
        (watch) => watch.mode !== "visit" || xurPresent(settled()),
      ).map((watch) => ({
        watch,
        name:
          watch.name ??
          (named
            ? vendorDef(watch.vendor)?.displayProperties.name
            : undefined) ??
          "\u00a0",
      }));
    },
    undefined,
    held<{ watch: Watch; name: string }>(),
  );
  const idle = createMemo(
    () => stock().filter((vendor) => !hasStock(vendor)),
    undefined,
    held<VendorState>(),
  );

  // Keyed on tiles to avoid refetching on a rebuilt stock
  const slotted = createMemo(
    () =>
      stock().flatMap((vendor) => [
        ...vendor.slots.flatMap((slot) => slot.items),
        ...vendor.rows.flat(),
      ]),
    undefined,
    held<VendorTile>(),
  );

  const [offered] = createResource(
    () => {
      const loaded = app.loaded();
      const fetched = vendors();
      const tiles = slotted();

      return loaded && fetched && tiles.length > 0
        ? { loaded, components: fetched.components, tiles }
        : undefined;
    },
    ({ loaded, components, tiles }) => vendorTiles(loaded, components, tiles),
    { initialValue: builtTiles() },
  );

  const priority = createMemo(
    () => {
      const fetched = vendors();

      return fetched === undefined
        ? []
        : priorityOffers(fetched.response, fetched.items).filter(
            (one) => one.available,
          );
    },
    undefined,
    held<Priority>(),
  );

  const { collected } = useCollectionData();

  const ranks = createMemo(
    () => rankResets(vendors()?.response),
    undefined,
    held<RankReset>(),
  );

  const openEntry = (item: DimItem) => navigate(itemEntryHref(item));

  return (
    <>
      <div class="flex flex-col gap-6 px-4 pt-3 pb-4">
        <div class="w-(--store-column)">
          <CharacterPicker
            characters={app.stores().filter((store) => !store.isVault)}
            selected={app.active()}
            onSelect={app.onCharacter}
          />
        </div>

        <Resets resets={resets()} now={now()} />

        <TableSection title="Order rewards waiting" each={payouts()}>
          {(payout) => (
            <TableRow>
              <TableCell class="w-2/5">{payout.name}</TableCell>
              <NumCell>{payout.waiting}</NumCell>
            </TableRow>
          )}
        </TableSection>

        <TableSection title="Rank resets" each={ranks()}>
          {(rank) => (
            <TableRow>
              <TableCell class="w-2/5">{rank.name}</TableCell>
              <TableCell>
                <Show
                  when={rank.rank >= rank.cap}
                  fallback={`Rank ${rank.rank} of ${rank.cap}`}
                >
                  <span class="text-warning">Ready to reset</span>
                </Show>
              </TableCell>
              <NumCell class="text-muted-foreground">
                {rank.resets !== undefined && plural(rank.resets, "reset")}
              </NumCell>
            </TableRow>
          )}
        </TableSection>

        <For each={challenges()}>
          {(group) => (
            <Challenges group={group} now={now()} values={values()} />
          )}
        </For>

        <TableSection title="Priority stock" each={priority()}>
          {(offer) => (
            <TableRow>
              <TableCell class="w-2/5">{offer.name}</TableCell>
              <TableCell class="text-muted-foreground">
                {offer.vendor}
              </TableCell>
              <NumCell>
                <For each={offer.costs}>
                  {(cost) => (
                    <>
                      {cost.quantity.toLocaleString()} {cost.name}
                    </>
                  )}
                </For>
              </NumCell>
            </TableRow>
          )}
        </TableSection>

        <Show
          when={!waiting()}
          fallback={
            <For each={pending()}>
              {(one) => <VendorPlaceholder name={one.name} watch={one.watch} />}
            </For>
          }
        >
          <For each={stock().filter(hasStock)}>
            {(vendor) => (
              <VendorSection
                vendor={vendor}
                items={offered()}
                now={now()}
                values={values()}
                collected={collected}
                onSelect={openEntry}
              />
            )}
          </For>
        </Show>

        <IdleVendors vendors={idle()} now={now()} />

        <ClaimedLog log={log()} />
      </div>

      <Show when={!railCollapsed()}>
        <aside class={RAIL} data-rail>
          <div class="flex min-h-0 flex-col gap-2 overflow-y-auto p-4">
            <Heading note={orders().length}>Active orders</Heading>
            <Show
              when={orders().length > 0}
              fallback={<p class="text-muted-foreground">No orders held.</p>}
            >
              <For each={orders()}>
                {(order) => (
                  <OrderCard order={order} now={now()} values={values()} />
                )}
              </For>
            </Show>
          </div>
        </aside>
      </Show>
    </>
  );
};
