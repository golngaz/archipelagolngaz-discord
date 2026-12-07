import type { DataPackage, DataPackageCache, GamePackage } from "archipelago.js";

/**
 * Cache mémoire des data packages (noms des items et locations de chaque jeu), partagé par toutes les connexions.
 * Sans lui, chaque connexion à un slot retéléchargerait les data packages de tous les jeux de la room.
 */
class InMemoryDataPackageCache implements DataPackageCache {
  private readonly packages = new Map<string, GamePackage>();

  async getPackage(game: string, checksum?: string): Promise<GamePackage | null> {
    return this.packages.get(cacheKey(game, checksum)) ?? null;
  }

  /** Retient les data packages reçus par un client, indexés par jeu et checksum. */
  remember(dataPackage: DataPackage): void {
    for (const [game, gamePackage] of Object.entries(dataPackage.games)) {
      this.packages.set(cacheKey(game, gamePackage.checksum), gamePackage);
    }
  }
}

function cacheKey(game: string, checksum = ""): string {
  return `${game}\u0000${checksum}`;
}

export const dataPackageCache = new InMemoryDataPackageCache();
