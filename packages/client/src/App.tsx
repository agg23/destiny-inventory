// @refresh reload
// Hot swapping App reruns load and keeps the old session alive
import type { DimStore } from "app/inventory/store-types";
import { useLocation, useNavigate } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  Show,
  type JSX,
} from "solid-js";

import { CompareSheet } from "./components/CompareSheet.tsx";
import { GuestBanner } from "./components/header/GuestBanner.tsx";
import { Header } from "./components/header/Header.tsx";
import { HeaderActions } from "./components/header/HeaderActions.tsx";
import { HeaderSearch } from "./components/header/HeaderSearch.tsx";
import { HeaderStatus } from "./components/header/HeaderStatus.tsx";
import { PageNav } from "./components/header/PageNav.tsx";
import { HoverCards } from "./components/HoverCards.tsx";
import { Loading } from "./components/lib/Loading.tsx";
import { useNoteLeaveGuard } from "./components/NoteEditor.tsx";
import { Rail } from "./components/rail/Rail.tsx";
import { SignIn } from "./components/SignIn.tsx";
import { TagConfirm } from "./components/TagConfirm.tsx";
import { Toasts } from "./components/Toasts.tsx";
import { TrashSheet } from "./components/TrashSheet.tsx";
import { TrashWatch } from "./components/TrashWatch.tsx";
import { UpdateDialog } from "./components/UpdateDialog.tsx";
import { createActiveCharacter } from "./core/app/activeCharacter.ts";
import { createAutotagger } from "./core/app/autotagger.ts";
import { createEntrySearch } from "./core/app/entrySearch.ts";
import { createIconWarmup } from "./core/app/iconWarmup.ts";
import { createItemMoves } from "./core/app/itemMoves.ts";
import { createMatched } from "./core/app/matched.ts";
import { previewPlaying } from "./core/app/preview.ts";
import { createProfileRefresh } from "./core/app/profileRefresh.ts";
import { createQuery } from "./core/app/query.ts";
import { createRuns } from "./core/app/runs.ts";
import { createSelection } from "./core/app/selection.ts";
import { createSession } from "./core/app/session.ts";
import { AppContext, type AppState } from "./core/app/state.ts";
import { messageOf } from "./core/error.ts";
import { acquired } from "./core/items/arrivals.ts";
import { syncAutotag } from "./core/items/autotag.ts";
import { startClarity } from "./core/items/clarity.ts";
import { syncNotes } from "./core/items/notes.ts";
import { syncPerkPreferences } from "./core/items/perkPreferences.ts";
import { clearPerk } from "./core/items/perkPreview.ts";
import { clear } from "./core/items/preview.ts";
import { syncTags } from "./core/items/tags.ts";
import { activeStore } from "./core/profile/active.ts";
import { defs } from "./core/profile/defs.ts";
import type { LoadResult } from "./core/profile/loadTypes.ts";
import { subscribeStores } from "./core/profile/moves.ts";
import { railRoomy } from "./core/rail.ts";
import { useUrl } from "./core/router.ts";
import { itemSearch } from "./core/search/search.ts";
import { settings } from "./core/settings.ts";
import { startStats } from "./core/stats/log.ts";
import { showToast } from "./core/toast.ts";
import { syncOrders } from "./core/todo/orders.ts";
import { startUpdateCheck } from "./core/update.ts";
import { tabHref, TABS, type Tab } from "./core/url.ts";

const RAILED: Tab[] = ["vault", "todo", "loadouts"];

export const App = (props: { primed?: LoadResult; children?: JSX.Element }) => {
  const url = useUrl();
  const location = useLocation();
  const navigate = useNavigate();
  const session = createSession(url, props.primed);
  const { active, setActive } = createActiveCharacter(url, session.current);
  const query = createQuery(url);

  useNoteLeaveGuard();
  onCleanup(startUpdateCheck());

  createEffect(() => {
    if (session.authed()) {
      void syncTags();
      void syncNotes();
      void syncPerkPreferences();
      void syncAutotag();
    }
  });

  createEffect(() =>
    document.documentElement.style.setProperty(
      "--tile",
      `${settings().tile}px`,
    ),
  );

  createEffect(() => {
    const loaded = session.current();

    if (loaded && !session.viewing()) {
      syncOrders(loaded.stores, loaded.orderRewards);
    }
  });

  createIconWarmup(session.current);

  const loaded = createMemo(() => session.current() !== undefined);

  createEffect(() => {
    if (loaded()) {
      onCleanup(startClarity());
    }
  });

  // Keyed on the id, a new session object would restart the recorder
  const statsMembership = createMemo(() => {
    const loaded = session.current();

    return loaded && !session.viewing() && !loaded.session.guest
      ? loaded.session.membership.membershipId
      : undefined;
  });

  createEffect(
    on(statsMembership, (membershipId) => {
      const store = session.current()?.session.store;

      if (membershipId && store) {
        onCleanup(startStats(store, membershipId));
      }
    }),
  );

  const tab = (): Tab =>
    TABS.find((one) => location.pathname.startsWith(`/${one}`)) ?? "vault";

  // Vendors and orders need that account's own token
  createEffect(() => {
    if (session.viewing() && tab() === "todo") {
      navigate(tabHref("vault"), { replace: true });
    }
  });

  // Navigating away can unmount the hovered element without a mouseleave
  createEffect(
    on(
      () => `${location.pathname}${location.search}`,
      () => {
        clear();
        clearPerk();
      },
      { defer: true },
    ),
  );

  const [moved, setMoved] = createSignal<DimStore[] | undefined>(undefined);

  // The move engine mutates its own stores and never holds a guest
  const stores = () =>
    (session.viewing()
      ? session.current()?.stores
      : moved() ?? session.current()?.stores) ?? [];

  onCleanup(subscribeStores((next) => setMoved([...next])));

  const filtersItems = () => tab() === "vault";

  const itemEngine = itemSearch(stores, defs);

  const entrySearch = createEntrySearch(session.current, stores, url, navigate);

  // A stale ?q= skews counts on other tabs
  const itemQuery = () => (filtersItems() ? query.typed() : "");
  const { matched, shown } = createMatched(
    stores,
    itemQuery,
    query.previewQuery,
    () =>
      tab() === "vault" && settings().hideOtherClasses
        ? (activeStore(active(), stores()) ??
            stores().find((store) => !store.isVault))?.classType
        : undefined,
  );

  const runs = createRuns(session.current, stores);
  const selection = createSelection(url, stores, session.current);
  const moves = createItemMoves(session.viewing, () => refresh.refreshSoon());

  createAutotagger({
    current: session.current,
    stores,
    viewing: session.viewing,
    moving: moves.moving,
    moveAll: moves.moveMany,
  });

  const refresh = createProfileRefresh({
    current: session.current,
    viewing: session.viewing,
    tab,
    busy: () =>
      Boolean(moves.moving()) ||
      Boolean(session.viewing()) ||
      session.awaitingLive(),
    refetchGuest: session.refetchGuest,
    setUpgraded: session.setUpgraded,
    setActive,
    syncNow: runs.syncNow,
    syncedAt: runs.syncedAt,
  });

  const state: AppState = {
    loaded: session.current,
    stores,
    active: () => activeStore(active(), stores()),
    playing: () =>
      active().playing ??
      (previewPlaying() ? activeStore(active(), stores())?.id : undefined),
    matched,
    shown,
    query: query.typed,
    previewQuery: query.previewQuery,
    pinned: selection.pinned,
    selected: selection.selected,
    isSelected: (item) => selection.selectedSet().has(item.id),
    awaitingPins: selection.awaitingPins,
    compared: selection.compared,
    feed: () => acquired(stores()),
    moving: moves.moving,
    refreshing: () => refresh.refreshing() || session.awaitingLive(),
    runs: runs.runs,
    syncing: runs.syncing,
    syncError: runs.syncError,
    timings: runs.timings,
    onPin: selection.pin,
    onToggle: selection.toggle,
    onExtend: selection.extend,
    onSelectMany: selection.selectMany,
    onUnpin: selection.unpin,
    onClearSelection: selection.unpinAll,
    onCompare: selection.compare,
    onCloseCompare: selection.closeCompare,
    onMove: moves.onMove,
    onCollect: (items, target) =>
      void moves.moveMany(items, target, "Collecting"),
    onMoveMany: (items, target) => void moves.moveMany(items, target, "Moving"),
    onMoveAll: moves.moveMany,
    refresh: refresh.refreshAll,
    onCharacter: (store) => url.push({ character: store.id }),
    onQuery: query.onQuery,
  };

  const globalRail = () =>
    !RAILED.includes(tab()) && !!state.playing() && railRoomy();

  return (
    <main on:click={{ handleEvent: selection.onBackground, capture: true }}>
      <Show when={!session.needsSignIn()} fallback={<SignIn />}>
        <Header>
          <Show when={session.viewing()}>
            <GuestBanner
              name={session.guestName()}
              onLeave={session.onLeave}
            />
          </Show>

          <div class="flex h-11 items-center gap-3 px-4">
            <PageNav tab={tab()} guest={!!session.viewing()} />

            <HeaderSearch
              url={url}
              tab={tab()}
              filtersItems={filtersItems()}
              query={query.typed()}
              loaded={session.current()}
              shown={shown()}
              engine={itemEngine}
              entries={entrySearch.entryMatches}
              onQuery={query.onQuery}
              onPreview={query.setPreviewQuery}
              onSet={entrySearch.openSet}
              onFocus={entrySearch.primeWeapons}
            />

            <HeaderStatus
              failingSince={refresh.failingSince()}
              refreshedAt={refresh.refreshedAt()}
              syncError={runs.syncError()}
              guestError={session.guestError()}
            />

            <HeaderActions
              loaded={session.current()}
              stale={refresh.stale()}
              spinning={refresh.refreshing() || session.awaitingLive()}
              disabled={
                Boolean(moves.moving()) ||
                refresh.refreshing() ||
                session.awaitingLive()
              }
              refreshedAt={refresh.refreshedAt()}
              railed={RAILED.includes(tab()) || globalRail()}
              onRefresh={() =>
                void refresh
                  .refreshAll()
                  .catch((e: unknown) => showToast(messageOf(e), "danger"))
              }
              onGuest={session.onGuest}
            />
          </div>
        </Header>

        <Show when={session.error()}>
          {(e) => <p class="p-4 text-destructive">{e().message}</p>}
        </Show>

        <Show when={session.loading() && !session.current()}>
          <Loading label="Loading inventory" />
        </Show>

        <div class="has-[[data-rail]:not([data-floating])]:mr-(--rail)">
          <AppContext.Provider value={state}>
            <TrashWatch />
            {props.children}
            <Show when={globalRail()}>
              <Rail />
            </Show>
            <CompareSheet />
            <TrashSheet />
          </AppContext.Provider>
        </div>

        <HoverCards
          pinned={selection.pinned()}
          loaded={session.current()}
          stores={stores()}
        />
      </Show>

      <Toasts />
      <TagConfirm />
      <UpdateDialog />
    </main>
  );
};
