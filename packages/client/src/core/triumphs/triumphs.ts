import type {
  DestinyObjectiveProgress,
  DestinyRecordComponent,
} from "bungie-api-ts/destiny2";
import { DestinyRecordState } from "bungie-api-ts/destiny2";
import { sum, sumBy } from "es-toolkit";

import { defs, globalConstants } from "../profile/defs.ts";
import type { TriumphTree } from "../url.ts";

export interface TriumphObjective {
  label: string;
  progress: number;
  goal: number;
}

export interface Triumph {
  hash: number;
  name: string;
  description: string;
  icon: string | undefined;
  objectives: TriumphObjective[];
  progress: number;
  goal: number;
  step: number | undefined;
  steps: number;
  complete: boolean;
  redeemed: boolean;
  secret: boolean;
  gilding: boolean;
  points: number;
}

export interface SealBadge {
  earned: string;
  unearned: string;
}

export interface TriumphLeaf {
  hash: number;
  label: string;
  title: string | undefined;
  badge: SealBadge | undefined;
  records: number[];
}

export interface TriumphGroup {
  hash: number;
  label: string;
  category: string;
  leaves: TriumphLeaf[];
}

export interface TriumphSection {
  label: string;
  groups: TriumphGroup[];
}

const nodeName = (hash: number): string =>
  defs()?.PresentationNode.getOptional(hash)?.displayProperties?.name ?? "";

const childNodes = (hash: number): number[] =>
  (
    defs()?.PresentationNode.getOptional(hash)?.children?.presentationNodes ??
    []
  ).map((child) => child.presentationNodeHash);

const childRecords = (hash: number): number[] =>
  (defs()?.PresentationNode.getOptional(hash)?.children?.records ?? []).map(
    (child) => child.recordHash,
  );

const sealTitle = (hash: number): string | undefined => {
  const loaded = defs();
  const node = loaded?.PresentationNode.getOptional(hash);
  const record = loaded?.Record.getOptional(node?.completionRecordHash ?? 0);

  // No English title differs by gender
  return record?.titleInfo?.hasTitle
    ? Object.values(record.titleInfo.titlesByGender)[0]
    : undefined;
};

const sealBadge = (hash: number): SealBadge | undefined => {
  const display = defs()?.PresentationNode.getOptional(hash)?.displayProperties;

  if (!display?.icon) {
    return undefined;
  }

  // Gold badge first, then the silver one
  const sequences = display.iconSequences ?? [];

  return {
    earned: sequences[0]?.frames[0] ?? display.icon,
    unearned: sequences[1]?.frames[0] ?? display.icon,
  };
};

/** The presentation node tree under a root, grouped for the rail */
export const triumphSections = (tree: TriumphTree): TriumphSection[] => {
  const constants = globalConstants();

  if (!constants) {
    return [];
  }

  if (tree === "seals") {
    const groups = childNodes(constants.activeSealsRootNodeHash).map(
      (hash): TriumphGroup => ({
        hash,
        label: nodeName(hash),
        category: nodeName(hash),
        leaves: [
          {
            hash,
            label: nodeName(hash),
            title: sealTitle(hash),
            badge: sealBadge(hash),
            records: childRecords(hash),
          },
        ],
      }),
    );

    return [{ label: "", groups }];
  }

  // Triumph records always sit three nodes under the root
  const sections = childNodes(constants.activeTriumphsRootNodeHash).map(
    (section): TriumphSection => ({
      label: nodeName(section),
      groups: childNodes(section).map((group) => ({
        hash: group,
        label: nodeName(group),
        category: nodeName(group),
        leaves: childNodes(group).map((leaf) => ({
          hash: leaf,
          label: nodeName(leaf),
          title: undefined,
          badge: undefined,
          records: childRecords(leaf),
        })),
      })),
    }),
  );
  const labels = sections.flatMap((section) =>
    section.groups.map((group) => group.label),
  );

  // Every destination has a World and an Activities
  for (const section of sections) {
    for (const group of section.groups) {
      if (labels.filter((label) => label === group.label).length > 1) {
        group.category = `${section.label} ${group.label}`;
      }
    }
  }

  return sections;
};

/** Every category: value that selects a leaf */
export const leafCategories = (
  section: TriumphSection,
  group: TriumphGroup,
  leaf: TriumphLeaf,
): string[] =>
  [section.label, group.label, group.category, leaf.label].filter(
    (label) => label !== "",
  );

const objectiveOf = (
  objective: DestinyObjectiveProgress,
): TriumphObjective => ({
  label:
    defs()?.Objective.getOptional(objective.objectiveHash)
      ?.progressDescription ?? "",
  progress: Math.min(objective.progress ?? 0, objective.completionValue),
  goal: objective.completionValue,
});

/** A record's live state, undefined when the game hides it */
export const triumphOf = (
  hash: number,
  held: Record<number, DestinyRecordComponent>,
): Triumph | undefined => {
  const def = defs()?.Record.getOptional(hash);
  const live = held[hash];

  if (
    !def ||
    !live ||
    def.redacted ||
    live.state & DestinyRecordState.Invisible
  ) {
    return undefined;
  }

  const redeemed = (live.state & DestinyRecordState.RecordRedeemed) !== 0;
  const intervals = live.intervalObjectives ?? [];
  const obscured = (live.state & DestinyRecordState.Obscured) !== 0;
  const name = obscured
    ? def.stateInfo?.obscuredName || "Secret triumph"
    : def.displayProperties.name;
  const description = obscured
    ? (def.stateInfo?.obscuredDescription ?? "")
    : def.displayProperties.description;
  const icon = obscured ? undefined : def.displayProperties.icon || undefined;

  if (intervals.length > 0) {
    const current = intervals.findIndex((interval) => !interval.complete);
    const complete = current === -1;
    const shown = complete ? intervals.length - 1 : current;
    const objectives = obscured
      ? []
      : intervals.slice(shown, shown + 1).map(objectiveOf);
    const scores = (def.intervalInfo?.intervalObjectives ?? []).map(
      (interval) => interval.intervalScoreValue,
    );

    return {
      hash,
      name,
      description,
      icon,
      objectives,
      progress: sumBy(objectives, (one) => one.progress),
      goal: sumBy(objectives, (one) => one.goal),
      step: shown + 1,
      steps: intervals.length,
      complete,
      redeemed,
      secret: obscured,
      gilding: def.forTitleGilding,
      points: sum(scores),
    };
  }

  const objectives = obscured ? [] : (live.objectives ?? []).map(objectiveOf);

  return {
    hash,
    name,
    description,
    icon,
    objectives,
    progress: sumBy(objectives, (one) => one.progress),
    goal: sumBy(objectives, (one) => one.goal),
    step: undefined,
    steps: 0,
    complete:
      redeemed || (live.state & DestinyRecordState.ObjectiveNotCompleted) === 0,
    redeemed,
    secret: obscured,
    gilding: def.forTitleGilding,
    points: def.completionInfo?.ScoreValue ?? 0,
  };
};

/** Shown records under a leaf, in manifest order */
export const leafTriumphs = (
  leaf: TriumphLeaf,
  held: Record<number, DestinyRecordComponent>,
): Triumph[] =>
  leaf.records.flatMap((hash) => {
    const triumph = triumphOf(hash, held);

    return triumph ? [triumph] : [];
  });
