import { UserFacingError } from "../errors.js";
import { fuzzySearch } from "../search/fuzzySearch.js";
import type { Player, Run } from "./model.js";

/** Nombre de joueurs cités au plus dans le message « joueur introuvable » (limite de 2000 caractères de Discord). */
const MAX_LISTED_PLAYERS = 20;

/**
 * Un item destiné à un joueur, regroupé par nom (un même item peut exister en plusieurs exemplaires).
 * Volontairement sans emplacement : le bot ne révèle jamais où se trouve un item.
 */
export interface ItemSummary {
  readonly name: string;
  /** Nombre d'exemplaires destinés au joueur. */
  readonly count: number;
  /** Nombre d'exemplaires déjà trouvés (location cochée, ou inventaire de départ). */
  readonly found: number;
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

/** Tous les items destinés au joueur (y compris via ses item links), regroupés par nom, dans l'ordre alphabétique. */
export function itemsOf(run: Run, player: Player): ItemSummary[] {
  const receiverSlots = new Set([
    player.slot,
    ...run.groups.filter((group) => group.memberSlots.includes(player.slot)).map((group) => group.slot),
  ]);

  const copies = [
    ...player.startingItems.map((item) => ({ name: item.name, found: true })),
    ...run.players.flatMap((finder) =>
      finder.locations
        .filter((location) => receiverSlots.has(location.item.receiverSlot))
        .map((location) => ({ name: location.item.name, found: location.checked })),
    ),
  ];

  const byName = new Map<string, { count: number; found: number }>();
  for (const copy of copies) {
    const summary = byName.get(copy.name) ?? { count: 0, found: 0 };
    summary.count += 1;
    summary.found += copy.found ? 1 : 0;
    byName.set(copy.name, summary);
  }
  return [...byName.entries()]
    .map(([name, { count, found }]) => ({ name, count, found }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Place d'abord ce qui n'est pas terminé, puis le reste, en gardant l'ordre d'origine dans chaque groupe.
 * À appliquer avant `fuzzySearch` : son tri est stable, donc à pertinence égale cet ordre est conservé.
 */
export function unfinishedFirst<T>(entries: readonly T[], isDone: (entry: T) => boolean): T[] {
  return [...entries.filter((entry) => !isDone(entry)), ...entries.filter(isDone)];
}

export function progressOf(player: Player): PlayerProgress {
  const total = player.locations.length;
  const checked = player.locations.filter((location) => location.checked).length;
  return { player, checked, total, ratio: total === 0 ? 1 : checked / total };
}
