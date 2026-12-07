import type { Client } from "archipelago.js";

/**
 * Ferme la connexion d'un client, y compris si elle s'établit plus tard.
 *
 * `socket.disconnect()` ne fait rien tant que la connexion n'est pas établie : si on abandonne une connexion
 * en cours (timeout), elle resterait ouverte une fois établie. On la ferme donc aussi quand `pending` se termine.
 */
export function closeClient(client: Client, pending: Promise<unknown>): void {
  client.socket.disconnect();
  pending.then(
    () => client.socket.disconnect(),
    () => undefined,
  );
}
