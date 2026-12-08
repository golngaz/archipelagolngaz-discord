import { fetchCurrentSeed } from "../archipelago/fetchCurrentSeed.js";
import {
  describeLoginError,
  isUnknownSlotError,
  readSlot,
  type ReadSlotOptions,
  type SlotCredentials,
  type SlotSnapshot,
} from "../archipelago/readSlot.js";
import { ServerAddress } from "../archipelago/ServerAddress.js";
import { errorMessage, UserFacingError } from "../errors.js";
import { logger } from "../logger.js";
import type { GuildSettings, GuildStorage, ServerSettings } from "../storage/GuildStorage.js";
import { KeyedLock } from "../utils/KeyedLock.js";
import { mapWithConcurrency } from "../utils/mapWithConcurrency.js";
import type { Run } from "./model.js";
import { findPlayer } from "./queries.js";
import { applySnapshot, buildRun } from "./runBuilder.js";

/** Connexions simultanées au serveur lors de l'extraction d'une run. */
const EXTRACTION_CONCURRENCY = 4;
/**
 * Durée pendant laquelle l'état d'un joueur est considéré à jour.
 * Chaque rafraîchissement fait apparaître « le bot a rejoint / quitté » chez les joueurs : on limite ce bruit.
 */
const REFRESH_TTL_MS = 60_000;
/** Nombre maximal de slots essayés pour découvrir une nouvelle run (une tentative refusée est invisible des joueurs). */
const MAX_SLOT_CANDIDATES = 25;

/** Quels joueurs relire sur le serveur avant de répondre, si la run demandée est celle en ligne. */
export type RefreshScope = { readonly player: string } | "all";

export interface ResolvedRun {
  readonly run: Run;
  /** `true` si c'est la run actuellement en ligne (données fraîches), `false` si ce sont des données sauvegardées. */
  readonly live: boolean;
}

export interface ServerStatus {
  readonly address: string;
  /** Seed de la run en ligne, `undefined` si le serveur est injoignable. */
  readonly liveSeed: string | undefined;
  /** La run en ligne, si elle a pu être enregistrée. */
  readonly liveRun: Run | undefined;
  /** Pourquoi la run en ligne n'a pas pu être enregistrée (ex. le slot configuré n'existe pas dans cette run). */
  readonly extractionError: string | undefined;
  readonly lastOnlineSeed: string | undefined;
}

interface LiveState {
  readonly seed: string | undefined;
  readonly run: Run | undefined;
  readonly extractionError: string | undefined;
}

/**
 * Cœur de l'application : vérifie l'état du serveur, enregistre chaque nouvelle run rencontrée
 * et détermine sur quelle run répondre.
 *
 * Les opérations qui écrivent sont sérialisées par serveur Discord pour ne jamais corrompre ses fichiers ;
 * les lectures seules (`listRuns`, `getDefaultRun`) passent hors verrou, ce que permet l'écriture atomique.
 */
export class RunService {
  private readonly lock = new KeyedLock();

  constructor(private readonly storage: GuildStorage) {}

  /** Configure le serveur Archipelago et enregistre la run en cours. Rien n'est sauvegardé en cas d'échec. */
  configure(guildId: string, server: ServerSettings): Promise<Run> {
    return this.lock.run(guildId, async () => {
      const address = ServerAddress.parse(server.address);
      const seed = await fetchCurrentSeed(address);
      if (!seed) {
        throw new UserFacingError(`Le serveur \`${address}\` est injoignable.`);
      }

      let run = await this.storage.getRun(guildId, seed);
      if (run) {
        // Run déjà connue : on vérifie quand même que le slot et le mot de passe fournis sont valides.
        const { snapshot } = await this.readFirstAcceptedSlot(address, server, [server.slot], { scoutLocations: false });
        const player = run.players.find((candidate) => candidate.slot === snapshot.slot.slot);
        if (player) {
          applySnapshot(run, player, snapshot);
        }
      } else {
        run = (await this.extractRun(address, server, [server.slot])).run;
        assertSameRun(run, seed);
      }
      run.lastSeenOnlineAt = new Date().toISOString();
      await this.storage.saveRun(guildId, run);
      const settings = await this.storage.getSettings(guildId);
      await this.storage.saveSettings(guildId, {
        server,
        lastOnlineSeed: seed,
        knownServers: { ...settings.knownServers, [server.address]: server },
      });
      return run;
    });
  }

  /** Vérifie si le serveur est en ligne et enregistre sa run si elle est nouvelle. */
  status(guildId: string): Promise<ServerStatus> {
    return this.lock.run(guildId, async () => {
      const settings = await this.storage.getSettings(guildId);
      const server = requireServer(settings);
      const live = await this.syncLiveRun(guildId, settings, server);
      return {
        address: server.address,
        liveSeed: live.seed,
        liveRun: live.run,
        extractionError: live.extractionError,
        lastOnlineSeed: live.seed ?? settings.lastOnlineSeed,
      };
    });
  }

  /**
   * Détermine la run sur laquelle répondre : celle demandée, sinon celle en ligne, sinon la dernière vue en ligne.
   * Si c'est la run en ligne, les joueurs concernés sont d'abord relus sur le serveur.
   */
  resolveRun(guildId: string, options: { seed?: string | undefined; refresh: RefreshScope }): Promise<ResolvedRun> {
    return this.lock.run(guildId, async () => {
      const settings = await this.storage.getSettings(guildId);
      const server = requireServer(settings);
      const live = await this.syncLiveRun(guildId, settings, server);

      const seed = options.seed ?? live.seed ?? settings.lastOnlineSeed;
      if (!seed) {
        throw new UserFacingError(
          "Aucune run par défaut et le serveur n'héberge pas de run en ce moment : " +
            "précise l'option `run` ou choisis une run avec `/set` (voir `/runs`).",
        );
      }
      if (seed === live.seed && !live.run) {
        throw new UserFacingError(`Impossible d'enregistrer la run en ligne (${seed}) : ${live.extractionError}`);
      }

      const run = seed === live.seed ? live.run : await this.storage.getRun(guildId, seed);
      if (!run) {
        throw new UserFacingError(`Run « ${seed} » inconnue. Utilise \`/runs\` pour voir les runs enregistrées.`);
      }

      if (seed === live.seed) {
        await this.refreshPlayers(run, server, options.refresh);
        await this.storage.saveRun(guildId, run);
      }
      return { run, live: seed === live.seed };
    });
  }

  /** Adresse `hôte:port` du serveur configuré, sans l'interroger. */
  async getServerAddress(guildId: string): Promise<string> {
    return requireServer(await this.storage.getSettings(guildId)).address;
  }

  /** Runs enregistrées, de la plus récemment vue en ligne à la plus ancienne. */
  async listRuns(guildId: string): Promise<{ runs: Run[]; lastOnlineSeed: string | undefined }> {
    const [runs, settings] = await Promise.all([this.storage.listRuns(guildId), this.storage.getSettings(guildId)]);
    runs.sort((a, b) => b.lastSeenOnlineAt.localeCompare(a.lastSeenOnlineAt));
    return { runs, lastOnlineSeed: settings.lastOnlineSeed };
  }

  /** Run utilisée par défaut, sans interroger le serveur (pour l'autocomplétion, qui doit répondre en moins de 3 s). */
  async getDefaultRun(guildId: string, seed?: string): Promise<Run | undefined> {
    const target = seed ?? (await this.storage.getSettings(guildId)).lastOnlineSeed;
    return target ? this.storage.getRun(guildId, target) : undefined;
  }

  /**
   * Bascule sur une run enregistrée : son serveur devient le serveur interrogé,
   * et elle devient la run par défaut tant que ce serveur est hors ligne.
   */
  selectRun(guildId: string, seed: string): Promise<Run> {
    return this.lock.run(guildId, async () => {
      const run = await this.storage.getRun(guildId, seed);
      if (!run) {
        throw new UserFacingError(`Run « ${seed} » inconnue. Utilise \`/runs\` pour voir les runs enregistrées.`);
      }
      const settings = await this.storage.getSettings(guildId);
      // Le serveur quitté est mémorisé aussi, pour pouvoir y revenir avec ses identifiants.
      const knownServers = settings.server
        ? { ...settings.knownServers, [settings.server.address]: settings.server }
        : settings.knownServers;

      await this.storage.saveSettings(guildId, {
        server: knownServers[run.address] ?? guessServerSettings(run),
        lastOnlineSeed: seed,
        knownServers,
      });
      return run;
    });
  }

  /**
   * Supprime une run enregistrée. Refusé si c'est la run en ligne : elle serait réenregistrée à la commande suivante.
   * Si c'était la run par défaut, il n'y a plus de run par défaut jusqu'au prochain passage en ligne ou `/set`.
   * Les identifiants du serveur de la run (`knownServers`) sont conservés.
   * @returns la run supprimée et si elle était la run par défaut.
   */
  removeRun(guildId: string, seed: string): Promise<{ run: Run; wasDefault: boolean }> {
    return this.lock.run(guildId, async () => {
      const run = await this.storage.getRun(guildId, seed);
      if (!run) {
        throw new UserFacingError(`Run « ${seed} » inconnue. Utilise \`/runs\` pour voir les runs enregistrées.`);
      }

      const settings = await this.storage.getSettings(guildId);
      // Seul le serveur configuré est interrogé (et donc réenregistré) : on compare sa seed, pas son adresse,
      // qui peut être écrite autrement que celle de la run (`localhost` / `127.0.0.1`, casse…).
      if (settings.server) {
        const liveSeed = await fetchCurrentSeed(ServerAddress.parse(settings.server.address));
        if (liveSeed === run.seedName) {
          throw new UserFacingError(
            `La run \`${run.seedName}\` est en ligne sur \`${settings.server.address}\` : elle serait réenregistrée aussitôt. ` +
              "Supprime-la une fois que le serveur héberge une autre run ou est arrêté.",
          );
        }
      }

      await this.storage.deleteRun(guildId, run.seedName);
      const wasDefault = settings.lastOnlineSeed === run.seedName;
      if (wasDefault) {
        await this.storage.saveSettings(guildId, { ...settings, lastOnlineSeed: undefined });
      }
      logger.info(`[${guildId}] Run ${run.seedName} supprimée.`);
      return { run, wasDefault };
    });
  }

  /**
   * Interroge le serveur. S'il est en ligne, enregistre sa run si on ne la connaît pas encore,
   * puis la retient comme dernière run en ligne (seulement si elle a pu être enregistrée).
   */
  private async syncLiveRun(guildId: string, settings: GuildSettings, server: ServerSettings): Promise<LiveState> {
    const address = ServerAddress.parse(server.address);
    const seed = await fetchCurrentSeed(address);
    if (!seed) {
      return { seed: undefined, run: undefined, extractionError: undefined };
    }

    let run = await this.storage.getRun(guildId, seed);
    let currentServer = server;
    if (!run) {
      logger.info(`[${guildId}] Nouvelle run détectée sur ${address} : ${seed}.`);
      try {
        const extraction = await this.extractRun(address, server, await this.candidateSlots(guildId, server));
        assertSameRun(extraction.run, seed);
        run = extraction.run;
        currentServer = { ...server, slot: extraction.slot };
      } catch (error) {
        return { seed, run: undefined, extractionError: errorMessage(error) };
      }
    }

    run.lastSeenOnlineAt = new Date().toISOString();
    await this.storage.saveRun(guildId, run);
    if (settings.lastOnlineSeed !== seed || currentServer !== server) {
      await this.storage.saveSettings(guildId, {
        server: currentServer,
        lastOnlineSeed: seed,
        knownServers: { ...settings.knownServers, [currentServer.address]: currentServer },
      });
    }
    return { seed, run, extractionError: undefined };
  }

  /**
   * Slots à essayer pour découvrir une nouvelle run sur la même adresse : le slot configuré,
   * puis les joueurs des runs précédentes de cette adresse (les plus récentes d'abord),
   * car les noms de joueurs se retrouvent souvent d'une run à l'autre.
   */
  private async candidateSlots(guildId: string, server: ServerSettings): Promise<string[]> {
    const { runs } = await this.listRuns(guildId);
    const previousPlayers = runs
      .filter((run) => run.address === server.address)
      .flatMap((run) => run.players.map((player) => player.name));
    return [...new Set([server.slot, ...previousPlayers])].slice(0, MAX_SLOT_CANDIDATES);
  }

  /**
   * Lit chaque joueur de la run en cours sur le serveur, contenu de ses locations compris.
   * @returns la run et le slot qui a permis de la découvrir.
   */
  private async extractRun(
    address: ServerAddress,
    server: ServerSettings,
    candidateSlots: readonly string[],
  ): Promise<{ run: Run; slot: string }> {
    const { snapshot: first, slot } = await this.readFirstAcceptedSlot(address, server, candidateSlots, {
      scoutLocations: true,
    });

    const otherPlayers = first.allSlots.filter((info) => info.kind === "player" && info.slot !== first.slot.slot);
    const others = await mapWithConcurrency(otherPlayers, EXTRACTION_CONCURRENCY, (info) =>
      readSlot(address, credentialsOf(server, info.name), { scoutLocations: true }),
    );

    const run = buildRun(address.toString(), [first, ...others].sort((a, b) => a.slot.slot - b.slot.slot));
    logger.info(`Run ${run.seedName} extraite via le slot « ${slot} » : ${run.players.length} joueurs.`);
    return { run, slot };
  }

  /**
   * Lit le premier slot accepté par le serveur parmi les candidats.
   * Seul un slot inexistant fait passer au suivant : un mauvais mot de passe ou un serveur muet arrête tout.
   */
  private async readFirstAcceptedSlot(
    address: ServerAddress,
    server: ServerSettings,
    candidateSlots: readonly string[],
    options: ReadSlotOptions,
  ): Promise<{ snapshot: SlotSnapshot; slot: string }> {
    for (const slot of candidateSlots) {
      try {
        return { snapshot: await readSlot(address, credentialsOf(server, slot), options), slot };
      } catch (error) {
        if (!isUnknownSlotError(error) || candidateSlots.length === 1) {
          throw new UserFacingError(`Connexion à \`${address}\` impossible : ${describeLoginError(error, slot)}.`);
        }
      }
    }
    throw new UserFacingError(
      `Aucun slot connu (${candidateSlots.join(", ")}) n'existe dans la run en cours sur \`${address}\`. ` +
        "Relance `/connect` avec un slot de cette run.",
    );
  }

  private async refreshPlayers(run: Run, server: ServerSettings, scope: RefreshScope): Promise<void> {
    const players = scope === "all" ? run.players : [findPlayer(run, scope.player)];
    const stale = players.filter((player) => Date.now() - Date.parse(player.refreshedAt) > REFRESH_TTL_MS);
    const address = ServerAddress.parse(server.address);

    await mapWithConcurrency(stale, EXTRACTION_CONCURRENCY, async (player) => {
      try {
        const snapshot = await readSlot(address, credentialsOf(server, player.name), { scoutLocations: false });
        applySnapshot(run, player, snapshot);
      } catch (error) {
        // On répond quand même, avec les dernières données connues de ce joueur.
        logger.warn(`Rafraîchissement de ${player.name} impossible : ${errorMessage(error)}`);
      }
    });
  }
}

/** La run extraite doit être celle annoncée par le serveur juste avant, sinon il a changé de run entre-temps. */
function assertSameRun(run: Run, expectedSeed: string): void {
  if (run.seedName !== expectedSeed) {
    throw new UserFacingError("Le serveur a changé de run pendant l'enregistrement : réessaie.");
  }
}

function requireServer(settings: GuildSettings): ServerSettings {
  if (!settings.server) {
    throw new UserFacingError("Aucun serveur configuré. Utilise `/connect` d'abord.");
  }
  return settings.server;
}

/**
 * Identifiants d'un serveur jamais configuré via `/connect` (données antérieures) :
 * n'importe quel joueur de la run permet de s'authentifier ; le mot de passe est supposé absent.
 */
function guessServerSettings(run: Run): ServerSettings {
  const [firstPlayer] = run.players;
  if (!firstPlayer) {
    throw new UserFacingError(`La run « ${run.seedName} » ne contient aucun joueur.`);
  }
  return { address: run.address, slot: firstPlayer.name, password: undefined };
}

function credentialsOf(server: ServerSettings, slot: string): SlotCredentials {
  return { slot, password: server.password };
}
