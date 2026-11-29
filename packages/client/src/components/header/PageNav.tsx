import * as HoverCard from "@kobalte/core/hover-card";
import { A } from "@solidjs/router";
import { createSignal, For, Show } from "solid-js";

import { tabHref, type Tab } from "../../core/url.ts";

const LABELS: Record<Tab, string> = {
  vault: "Vault",
  collections: "Collections",
  triumphs: "Triumphs",
  activities: "Activities",
  todo: "Todo",
  history: "History",
  stats: "Log",
  loadouts: "Loadouts",
  looks: "Looks",
};

const GROUPS: { label: string; tabs: [Tab, ...Tab[]] }[] = [
  { label: "Vault", tabs: ["vault", "looks", "loadouts"] },
  { label: "Account", tabs: ["collections", "triumphs"] },
  { label: "Operations", tabs: ["activities", "todo"] },
  { label: "Stats", tabs: ["stats", "history"] },
];

const PAGE_LINK = "inline-flex h-7 items-center rounded-md px-2.5";

const MENU_LINK = "z-dropdown-menu-item flex select-none items-center";

const PageGroup = (props: {
  label: string;
  tabs: [Tab, ...Tab[]];
  tab: Tab;
  guest: boolean;
}) => {
  const [open, setOpen] = createSignal(false);
  let overTrigger = false;

  const disabled = (one: Tab) => one === "todo" && props.guest;

  return (
    <HoverCard.Root
      open={open()}
      onOpenChange={(next) => {
        // Pressing the label counts as outside and blinks the menu shut
        if (!next && overTrigger) {
          return;
        }

        setOpen(next);
      }}
      openDelay={0}
      closeDelay={0}
      placement="bottom-start"
      gutter={4}
    >
      <HoverCard.Trigger
        as={A}
        href={tabHref(props.tabs[0])}
        class={PAGE_LINK}
        classList={{
          "bg-muted text-foreground": props.tabs.includes(props.tab),
          "text-muted-foreground hover:bg-muted/60 hover:text-foreground":
            !props.tabs.includes(props.tab),
        }}
        onPointerEnter={() => {
          overTrigger = true;
        }}
        onPointerLeave={() => {
          overTrigger = false;
        }}
      >
        {props.label}
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          class="z-50 z-dropdown-menu-content flex flex-col gap-0.5 outline-none"
        >
          <For each={props.tabs}>
            {(one) => (
              <Show
                when={!disabled(one)}
                fallback={
                  <span
                    class={`${MENU_LINK} cursor-default text-muted-foreground opacity-50`}
                    aria-disabled="true"
                  >
                    {LABELS[one]}
                  </span>
                }
              >
                <A
                  href={tabHref(one)}
                  class={MENU_LINK}
                  classList={{
                    "bg-muted text-foreground": props.tab === one,
                    "text-muted-foreground hover:bg-muted/60 hover:text-foreground":
                      props.tab !== one,
                  }}
                >
                  {LABELS[one]}
                </A>
              </Show>
            )}
          </For>
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
};

export const PageNav = (props: { tab: Tab; guest: boolean }) => (
  <nav class="flex shrink-0 items-center gap-1">
    <For each={GROUPS}>
      {(group) => (
        <PageGroup
          label={group.label}
          tabs={group.tabs}
          tab={props.tab}
          guest={props.guest}
        />
      )}
    </For>
  </nav>
);
