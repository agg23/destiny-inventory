import type {
  D2ManifestDefinitions,
  DefinitionTable,
} from "app/destiny2/d2-definitions";
import type { DestinyGlobalConstantsDefinition } from "bungie-api-ts/destiny2";

// DIM's manifest type predates the table
type Manifest = D2ManifestDefinitions & {
  GlobalConstants: DefinitionTable<DestinyGlobalConstantsDefinition>;
};

let current: D2ManifestDefinitions | undefined = undefined;

export const setDefs = (built: D2ManifestDefinitions) => {
  current = built;
};

export const defs = (): D2ManifestDefinitions | undefined => current;

export const globalConstants = ():
  DestinyGlobalConstantsDefinition | undefined => {
  if (!current) {
    return undefined;
  }

  return Object.values((current as Manifest).GlobalConstants.getAll())[0];
};
