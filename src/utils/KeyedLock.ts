/**
 * Exécute les tâches d'une même clé l'une après l'autre (les clés différentes restent parallèles).
 * Évite que deux commandes simultanées sur le même serveur Discord n'écrasent mutuellement leurs données.
 */
export class KeyedLock {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(task);
    this.tails.set(key, next.catch(() => undefined));
    return next;
  }
}
