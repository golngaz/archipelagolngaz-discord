import { UserFacingError } from "../errors.js";
import { fuzzySearch } from "../search/fuzzySearch.js";
import type { ItemRef, Location, Player, Run } from "./model.js";

/** Nombre de joueurs cités au plus dans le message « joueur introuvable » (limite de 2000 caractères de Discord). */
const MAX_LISTED_PLAYERS = 20;

/** Un item destiné à un joueur et l'endroit où il se trouve. */
export interface ItemEntry {
  readonly item: ItemRef;
  /** Absent pour un item de l'inventaire de départ. */
  readonly location: Location | undefined;
  /** Le joueur dans le monde duquel se trouve l'item. */
  readonly finder: Player | undefined;
  readonly found: boolean;
}

export interface PlayerProgress {
  readonly player: Player;
  readonly checked: number;
  readonly total: number;
  /** Entre 0 et 1. */
  readonly ratio: number;
}

/** Retrouve un joueur par son nom exact (sans tenir compte de la casse), sinon par recherche approximative. */
export function findPlayer(run: Run, name: string): Player {
  const exact = run.players.find((player) => player.name.toLowerCase() === name.trim().toLowerCase());
  const player = exact ?? fuzzySearch(run.players, name, (candidate) => candidate.name)[0];
  if (!player) {
    const names = run.players.slice(0, MAX_LISTED_PLAYERS).map((candidate) => candidate.name);
    if (run.players.length > MAX_LISTED_PLAYERS) {
      names.push("…");
    }
    throw new UserFacingError(`Joueur « ${name} » introuvable dans la run ${run.seedName}. Joueurs : ${names.join(", ")}.`);
  }
  return player;
}

/** Tous les items destinés au joueur (y compris via ses item links), où qu'ils soient dans le multiworld. */
export function itemsOf(run: Run, player: Player): ItemEntry[] {
  const receiverSlots = new Set([
    player.slot,
    ...run.groups.filter((group) => group.memberSlots.includes(player.slot)).map((group) => group.slot),
  ]);

  const placed = run.players.flatMap((finder) =>
    finder.locations
      .filter((location) => receiverSlots.has(location.item.receiverSlot))
      .map((location) => ({ item: location.item, location, finder, found: location.checked })),
  );
  const starting = player.startingItems.map((item) => ({ item, location: undefined, finder: undefined, found: true }));

  return [...starting, ...placed];
}

export function progressOf(player: Player): PlayerProgress {
  const total = player.locations.length;
  const checked = player.locations.filter((location) => location.checked).length;
  return { player, checked, total, ratio: total === 0 ? 1 : checked / total };
}
