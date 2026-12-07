import type {
  ApplicationCommandOptionChoiceData,
  AutocompleteInteraction,
  SlashCommandStringOption,
} from "discord.js";
import { fuzzySearch } from "../../search/fuzzySearch.js";
import type { CommandContext } from "./Command.js";

/** Options communes aux commandes qui lisent les données d'une run, avec leur autocomplétion. */
export const OPTION = {
  player: "player",
  search: "search",
  run: "run",
} as const;

/** Discord limite l'autocomplétion à 25 propositions, de 100 caractères au plus. */
const MAX_CHOICES = 25;
const MAX_CHOICE_NAME_LENGTH = 100;
/** Garde les titres d'embed sous la limite de 256 caractères de Discord. */
const MAX_SEARCH_LENGTH = 100;

export function playerOption(option: SlashCommandStringOption): SlashCommandStringOption {
  return option
    .setName(OPTION.player)
    .setDescription("Nom du joueur (slot) dans la run")
    .setRequired(true)
    .setAutocomplete(true);
}

export function searchOption(option: SlashCommandStringOption): SlashCommandStringOption {
  return option
    .setName(OPTION.search)
    .setDescription("Texte à chercher (recherche approximative) ; vide = tout afficher")
    .setMaxLength(MAX_SEARCH_LENGTH)
    .setRequired(false);
}

export function runOption(option: SlashCommandStringOption): SlashCommandStringOption {
  return option
    .setName(OPTION.run)
    .setDescription("Seed d'une run précise (par défaut : la run en ligne, sinon la run par défaut)")
    .setRequired(false)
    .setAutocomplete(true);
}

/** Autocomplétion des options `player` et `run`, à partir des données sauvegardées (sans interroger le serveur). */
export async function autocompleteRunOptions(
  interaction: AutocompleteInteraction<"cached">,
  { runs }: CommandContext,
): Promise<void> {
  const focused = interaction.options.getFocused(true);
  let choices: ApplicationCommandOptionChoiceData<string>[] = [];

  if (focused.name === OPTION.run) {
    const { runs: allRuns } = await runs.listRuns(interaction.guildId);
    choices = fuzzySearch(allRuns, focused.value, (run) => run.seedName).map((run) => ({
      name: truncate(`${run.seedName} (${run.players.length} joueur(s), ${run.address})`),
      value: run.seedName,
    }));
  }

  if (focused.name === OPTION.player) {
    const seed = interaction.options.getString(OPTION.run) ?? undefined;
    const run = await runs.getDefaultRun(interaction.guildId, seed);
    choices = fuzzySearch(run?.players ?? [], focused.value, (player) => player.name).map((player) => ({
      name: truncate(`${player.name} (${player.game})`),
      value: player.name,
    }));
  }

  await interaction.respond(choices.slice(0, MAX_CHOICES));
}

function truncate(text: string): string {
  return text.length > MAX_CHOICE_NAME_LENGTH ? `${text.slice(0, MAX_CHOICE_NAME_LENGTH - 1)}…` : text;
}
