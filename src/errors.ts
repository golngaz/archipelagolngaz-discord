/**
 * Erreur dont le message est destiné à l'utilisateur Discord tel quel
 * (serveur non configuré, joueur introuvable…), par opposition aux bugs.
 */
export class UserFacingError extends Error {
  override readonly name = "UserFacingError";
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
