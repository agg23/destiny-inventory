import { For, Show } from "solid-js";

import { Countdown } from "../../components/Countdown.tsx";
import { Heading } from "../../components/Heading.tsx";
import { HEADING_NOTE, SECTION } from "../../components/lib/text.ts";
import { RecordCard } from "../../components/RecordCard.tsx";
import type { ChallengeGroup, Period } from "../../core/todo/challenges.ts";
import { nextDailyReset, nextWeeklyReset } from "../../core/todo/reset.ts";

const PERIODS: Record<Period, string> = {
  daily: "Daily challenges",
  weekly: "Weekly challenges",
};

const resetOf = (period: Period, now: number): number =>
  period === "daily" ? nextDailyReset(now) : nextWeeklyReset(now);

export const Challenges = (props: {
  group: ChallengeGroup;
  now: number;
  values: Record<number, number>;
}) => (
  <section class={SECTION}>
    <Heading>
      {PERIODS[props.group.period]}
      <Countdown
        at={resetOf(props.group.period, props.now)}
        now={props.now}
        label="Resets"
        class={HEADING_NOTE}
      />
    </Heading>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-3">
      <For each={props.group.challenges}>
        {(challenge) => <RecordCard {...challenge} values={props.values} />}
      </For>
    </div>
  </section>
);
