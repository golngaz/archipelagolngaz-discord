import type { SlotSnapshot } from "../archipelago/readSlot.js";
import { UserFacingError } from "../errors.js";
import type { ItemRef, Player, Run } from "./model.js";

/**
 * Construit une run à partir des instantanés de chacun de ses joueurs
 * (obtenus avec `readSlot(..., { scoutLocations: true })`).
 */
export function buildRun(address: string, snapshots: readonly SlotSnapshot[]): Run {
  const [first] = snapshots;
  if (!first) {
    throw new Error("Impossible de construire une run sans aucun joueur.");
  }
  if (snapshots.some((snapshot) => snapshot.seedName !== first.seedName)) {
    throw new UserFacingError("Le serveur a changé de run pendant l'enregistrement : réessaie.");
  }
  const now = new Date().toISOString();

  return {
    seedName: first.seedName,
    address,
    firstSeenAt: now,
    lastSeenOnlineAt: now,
    players: snapshots.map((snapshot) => ({
      slot: snapshot.slot.slot,
      name: snapshot.slot.name,
      game: snapshot.slot.game,
      goalReached: snapshot.goalReached,
      locations: (snapshot.locations ?? []).map((location) => ({ ...location })),
      startingItems: startingItemsOf(snapshot),
      refreshedAt: now,
    })),
    groups: first.allSlots
      .filter((slot) => slot.kind === "group")
      .map(({ slot, name, memberSlots }) => ({ slot, name, memberSlots })),
  };
}

/**
 * Met à jour la run avec un instantané frais d'un joueur :
 * - ses locations cochées ;
 * - les locations des autres joueurs d'où proviennent les items qu'il a reçus (elles sont donc cochées) ;
 * - son objectif et son inventaire de départ.
 */
export function applySnapshot(run: Run, player: Player, snapshot: SlotSnapshot): void {
  const checked = new Set(snapshot.checkedLocationIds);
  for (const location of player.locations) {
    location.checked ||= checked.has(location.id);
  }

  for (const received of snapshot.receivedItems) {
    const sender = run.players.find((candidate) => candidate.slot === received.senderSlot);
    const location = sender?.locations.find((candidate) => candidate.id === received.locationId);
    if (location) {
      location.checked = true;
    }
  }

  player.goalReached = snapshot.goalReached;
  player.startingItems = startingItemsOf(snapshot);
  player.refreshedAt = new Date().toISOString();
}

function startingItemsOf(snapshot: SlotSnapshot): ItemRef[] {
  return snapshot.receivedItems.filter((received) => received.locationId < 0).map((received) => received.item);
}
