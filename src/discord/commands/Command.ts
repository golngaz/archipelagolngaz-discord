import type { AutocompleteInteraction, ChatInputCommandInteraction, SharedSlashCommand } from "discord.js";
import type { RunService } from "../../runs/RunService.js";

/** Dépendances partagées, injectées dans chaque commande. */
export interface CommandContext {
  readonly runs: RunService;
}

/** Une commande slash : sa définition (nom, options…), son exécution et, si besoin, son autocomplétion. */
export interface Command {
  readonly data: SharedSlashCommand;
  execute(interaction: ChatInputCommandInteraction<"cached">, context: CommandContext): Promise<void>;
  autocomplete?(interaction: AutocompleteInteraction<"cached">, context: CommandContext): Promise<void>;
}
