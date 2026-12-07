import { Client, clientStatuses, LoginError, slotTypes, type Item } from "archipelago.js";
import { errorMessage } from "../errors.js";
import type { ItemClassification, ItemRef, Location } from "../runs/model.js";
import { withTimeout } from "../utils/withTimeout.js";
import { closeClient } from "./closeClient.js";
import { dataPackageCache } from "./dataPackageCache.js";
import type { ServerAddress } from "./ServerAddress.js";

const LOGIN_TIMEOUT_MS = 20_000;
/** Lecture de l'état du slot après connexion ; le scout de toutes les locations peut être plus long que le login. */
const READ_TIMEOUT_MS = 30_000;

export interface SlotCredentials {
  readonly slot: string;
  readonly password: string | undefined;
}

export interface ReadSlotOptions {
  /** Lire aussi le contenu de toutes les locations du slot (nécessaire seulement à la première extraction). */
  readonly scoutLocations: boolean;
}

export type SlotKind = "player" | "group" | "spectator";

export interface SlotInfo {
  readonly slot: number;
  readonly name: string;
  readonly game: string;
  readonly kind: SlotKind;
  readonly memberSlots: readonly number[];
}

export interface ReceivedItem {
  readonly item: ItemRef;
  readonly senderSlot: number;
  /** Négatif pour les items donnés par le serveur (inventaire de départ, `!getitem`…). */
  readonly locationId: number;
}

/** Une location lue sur le serveur, avec son contenu. */
export type ScoutedLocation = Readonly<Location>;

/** Tout ce que le serveur expose à un client connecté sur un slot donné. */
export interface SlotSnapshot {
  readonly seedName: string;
  readonly slot: SlotInfo;
  /** Tous les slots de la run (joueurs, groupes, spectateurs). */
  readonly allSlots: readonly SlotInfo[];
  readonly goalReached: boolean;
  readonly checkedLocationIds: readonly number[];
  readonly receivedItems: readonly ReceivedItem[];
  /** Contenu des locations du slot ; présent uniquement si demandé (`scoutLocations`). */
  readonly locations: readonly ScoutedLocation[] | undefined;
}

/**
 * Se connecte en spectateur (« TextOnly ») sur un slot, lit son état puis se déconnecte.
 *
 * Un client ne peut lire que les données de son propre slot : pour connaître toute la run,
 * il faut donc appeler cette fonction pour chaque joueur.
 * Effet de bord visible : le serveur annonce l'arrivée puis le départ du bot à tous les joueurs.
 *
 * @throws si le serveur est injoignable, trop lent, ou refuse la connexion (slot inconnu, mauvais mot de passe).
 */
export async function readSlot(
  address: ServerAddress,
  credentials: SlotCredentials,
  options: ReadSlotOptions,
): Promise<SlotSnapshot> {
  const client = new Client({ maximumMessages: 0 });
  client.package.setCache(dataPackageCache);

  const loggingIn = client.login(address.toString(), credentials.slot, undefined, {
    // Jamais `undefined` : archipelago.js écraserait sa valeur par défaut et le serveur ne répondrait pas.
    password: credentials.password ?? "",
    slotData: false,
  });

  try {
    await withTimeout(loggingIn, LOGIN_TIMEOUT_MS, `Pas de réponse de ${address}.`);
    dataPackageCache.remember(client.package.exportPackage());
    return await withTimeout(readState(client, options), READ_TIMEOUT_MS, `Pas de réponse de ${address}.`);
  } finally {
    closeClient(client, loggingIn);
  }
}

/** Lit l'état du slot d'un client authentifié. */
async function readState(client: Client, options: ReadSlotOptions): Promise<SlotSnapshot> {
  const self = client.players.self;
  const allSlots: SlotInfo[] = Object.entries(client.players.slots).map(([slot, info]) => ({
    slot: Number(slot),
    name: info.name,
    game: info.game,
    kind: toSlotKind(info.type),
    memberSlots: info.group_members,
  }));
  const checkedLocationIds = client.room.checkedLocations;

  const [status, scoutedItems] = await Promise.all([
    client.storage.fetch<number | null>(`_read_client_status_${self.team}_${self.slot}`),
    options.scoutLocations
      ? client.scout([...checkedLocationIds, ...client.room.missingLocations])
      : Promise.resolve(undefined),
  ]);

  const checked = new Set(checkedLocationIds);
  return {
    seedName: client.room.seedName,
    slot: allSlots.find((slot) => slot.slot === self.slot) ?? {
      slot: self.slot,
      name: self.name,
      game: self.game,
      kind: "player",
      memberSlots: [],
    },
    allSlots,
    goalReached: status === clientStatuses.goal,
    checkedLocationIds,
    receivedItems: client.items.received.map((item) => ({
      item: toItemRef(item),
      senderSlot: item.sender.slot,
      locationId: item.locationId,
    })),
    locations: scoutedItems?.map((item) => ({
      id: item.locationId,
      name: item.locationName,
      checked: checked.has(item.locationId),
      item: { ...toItemRef(item), receiverSlot: item.receiver.slot },
    })),
  };
}

/** Le serveur a refusé la connexion parce que ce slot n'existe pas dans la run en cours. */
export function isUnknownSlotError(error: unknown): boolean {
  return error instanceof LoginError && error.errors.includes("InvalidSlot");
}

/** Traduit un échec de `readSlot` en message compréhensible. */
export function describeLoginError(error: unknown, slot: string): string {
  if (!(error instanceof LoginError)) {
    return errorMessage(error);
  }
  if (error.errors.includes("InvalidSlot")) {
    return `le slot « ${slot} » n'existe pas dans la run en cours`;
  }
  if (error.errors.includes("InvalidPassword")) {
    return "mot de passe incorrect";
  }
  return `connexion refusée (${error.errors.join(", ")})`;
}

function toItemRef(item: Item): ItemRef {
  return { id: item.id, name: item.name, classification: classify(item) };
}

function classify(item: Item): ItemClassification {
  if (item.progression) return "progression";
  if (item.useful) return "useful";
  if (item.trap) return "trap";
  return "filler";
}

function toSlotKind(type: number): SlotKind {
  switch (type) {
    case slotTypes.player:
      return "player";
    case slotTypes.group:
      return "group";
    default:
      return "spectator";
  }
}
