import { UserFacingError } from "../errors.js";

/**
 * Adresse d'un serveur Archipelago au format `hôte:port`.
 *
 * L'hôte peut être un nom de domaine (`archipelago.gg`), une IPv4 (`192.168.1.10`)
 * ou une IPv6 entre crochets (`[::1]`).
 */
export class ServerAddress {
  private static readonly PATTERN = /^(?<host>\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9.-]+):(?<port>\d{1,5})$/;

  private constructor(
    readonly host: string,
    readonly port: number,
  ) {}

  /**
   * Analyse une saisie utilisateur.
   * @throws {UserFacingError} si le format est invalide.
   */
  static parse(input: string): ServerAddress {
    const match = ServerAddress.PATTERN.exec(input.trim());
    const host = match?.groups?.["host"];
    const port = Number(match?.groups?.["port"]);

    if (!host || !Number.isInteger(port)) {
      throw new UserFacingError(`Adresse invalide « ${input} ». Format attendu : \`hôte:port\` (ex. \`archipelago.gg:38281\`).`);
    }
    if (port < 1 || port > 65535) {
      throw new UserFacingError(`Port invalide « ${port} » : il doit être compris entre 1 et 65535.`);
    }
    return new ServerAddress(host, port);
  }

  toString(): string {
    return `${this.host}:${this.port}`;
  }
}
