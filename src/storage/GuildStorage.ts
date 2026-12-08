import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Run } from "../runs/model.js";

/**
 * Le serveur Archipelago interrogé : configuré par `/connect` ou `/set`. Son slot peut être remplacé
 * automatiquement par celui qui a permis de découvrir une nouvelle run.
 */
export interface ServerSettings {
  readonly address: string;
  /** Slot utilisé pour s'authentifier et découvrir les autres joueurs. */
  readonly slot: string;
  readonly password: string | undefined;
}

export interface GuildSettings {
  readonly server: ServerSettings | undefined;
  /** Run par défaut : la dernière vue en ligne, ou choisie avec `/set`. Utilisée quand la run en ligne n'est pas disponible. */
  readonly lastOnlineSeed: string | undefined;
  /** Identifiants de chaque serveur déjà configuré, par adresse : permet à `/set` de rebasculer dessus. */
  readonly knownServers: Readonly<Record<string, ServerSettings>>;
}

/**
 * Persistance en fichiers JSON, un dossier par serveur Discord :
 *
 * ```
 * data/guilds/<guildId>/settings.json
 * data/guilds/<guildId>/runs/<seed>.json
 * ```
 */
export class GuildStorage {
  constructor(private readonly dataDir: string) {}

  async getSettings(guildId: string): Promise<GuildSettings> {
    const settings = await readJson<Partial<GuildSettings>>(this.settingsPath(guildId));
    return {
      server: settings?.server,
      lastOnlineSeed: settings?.lastOnlineSeed,
      knownServers: settings?.knownServers ?? {},
    };
  }

  async saveSettings(guildId: string, settings: GuildSettings): Promise<void> {
    await writeJson(this.settingsPath(guildId), settings);
  }

  async getRun(guildId: string, seedName: string): Promise<Run | undefined> {
    return readJson<Run>(this.runPath(guildId, seedName));
  }

  async saveRun(guildId: string, run: Run): Promise<void> {
    await writeJson(this.runPath(guildId, run.seedName), run);
  }

  /** Supprime le fichier d'une run. @returns `false` si elle n'existait pas. */
  async deleteRun(guildId: string, seedName: string): Promise<boolean> {
    try {
      await unlink(this.runPath(guildId, seedName));
      return true;
    } catch (error) {
      if (isNotFound(error)) {
        return false;
      }
      throw error;
    }
  }

  async listRuns(guildId: string): Promise<Run[]> {
    const directory = this.runsDir(guildId);
    const files = await readdir(directory).catch((error: unknown) => {
      if (isNotFound(error)) {
        return [];
      }
      throw error;
    });
    const runs = await Promise.all(
      files.filter((file) => file.endsWith(".json")).map((file) => readJson<Run>(path.join(directory, file))),
    );
    return runs.filter((run): run is Run => run !== undefined);
  }

  private guildDir(guildId: string): string {
    return path.join(this.dataDir, "guilds", safeFileName(guildId));
  }

  private settingsPath(guildId: string): string {
    return path.join(this.guildDir(guildId), "settings.json");
  }

  private runsDir(guildId: string): string {
    return path.join(this.guildDir(guildId), "runs");
  }

  private runPath(guildId: string, seedName: string): string {
    return path.join(this.runsDir(guildId), `${safeFileName(seedName)}.json`);
  }
}

/** Empêche une valeur saisie par un utilisateur (seed…) de sortir du dossier de données. */
function safeFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_");
}

async function readJson<T>(filePath: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T;
  } catch (error) {
    if (isNotFound(error)) {
      return undefined;
    }
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && (error as NodeJS.ErrnoException).code === "ENOENT";
}

/** Écriture atomique : un crash en pleine écriture ne laisse jamais un fichier à moitié écrit. */
async function writeJson(filePath: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(data, null, 2), "utf8");
  await rename(temporaryPath, filePath);
}
