/**
 * Modèle de données d'une run (une seed générée), tel qu'il est sauvegardé sur disque.
 * Les identifiants d'items et de locations sont ceux d'Archipelago.
 */

export type ItemClassification = "progression" | "useful" | "trap" | "filler";

export interface ItemRef {
  /** Identifiant Archipelago de l'item (partagé par toutes les copies d'un même item). */
  readonly id: number;
  readonly name: string;
  readonly classification: ItemClassification;
}

/** Un item placé dans une location, et le joueur qui le recevra. */
export interface PlacedItem extends ItemRef {
  readonly receiverSlot: number;
}

export interface Location {
  /** Identifiant Archipelago de la location (unique au sein d'un jeu). */
  readonly id: number;
  readonly name: string;
  checked: boolean;
  readonly item: PlacedItem;
}

export interface Player {
  readonly slot: number;
  readonly name: string;
  readonly game: string;
  goalReached: boolean;
  /** Les locations du monde de ce joueur et leur contenu. */
  readonly locations: readonly Location[];
  /** Items reçus directement du serveur (inventaire de départ), donc absents de toute location. */
  startingItems: readonly ItemRef[];
  /** Date ISO de la dernière lecture de l'état de ce joueur sur le serveur. */
  refreshedAt: string;
}

/** Un groupe d'item link : des items peuvent lui être destinés, ils profitent alors à tous ses membres. */
export interface Group {
  readonly slot: number;
  readonly name: string;
  readonly memberSlots: readonly number[];
}

export interface Run {
  readonly seedName: string;
  /** Adresse `hôte:port` sur laquelle la run a été vue. */
  readonly address: string;
  readonly firstSeenAt: string;
  lastSeenOnlineAt: string;
  readonly players: readonly Player[];
  readonly groups: readonly Group[];
}
