import { Client } from "archipelago.js";
import { withTimeout } from "../utils/withTimeout.js";
import { closeClient } from "./closeClient.js";
import type { ServerAddress } from "./ServerAddress.js";

const PROBE_TIMEOUT_MS = 10_000;

/**
 * Indique si le serveur est en ligne et, si oui, quelle run il héberge.
 *
 * Le serveur envoie le nom de la seed dès l'ouverture du WebSocket, avant toute authentification :
 * cette vérification est donc rapide et invisible pour les joueurs.
 *
 * @returns le nom de la seed, ou `undefined` si le serveur est injoignable.
 */
export async function fetchCurrentSeed(address: ServerAddress): Promise<string | undefined> {
  const client = new Client();
  const connecting = client.socket.connect(address.toString());
  try {
    const roomInfo = await withTimeout(connecting, PROBE_TIMEOUT_MS, `Pas de réponse de ${address}.`);
    return roomInfo.seed_name;
  } catch {
    return undefined;
  } finally {
    closeClient(client, connecting);
  }
}
