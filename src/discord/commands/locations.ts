import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import type { Location } from "../../runs/model.js";
import { findPlayer, progressOf, unfinishedFirst } from "../../runs/queries.js";
import { fuzzySearch } from "../../search/fuzzySearch.js";
import { joinWithinLimit, md, runFooter } from "../format.js";
import type { Command } from "./Command.js";
import {
  autocompleteRunOptions,
  deferReplyWithVisibility,
  OPTION,
  playerOption,
  publicOption,
  runOption,
  searchOption,
} from "./sharedOptions.js";

export const locationsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("locations")
    .setDescription("Cherche le nom exact des locations du monde d'un joueur, et si elles sont cochées.")
    .setContexts(InteractionContextType.Guild)
    .addStringOption(playerOption)
    .addStringOption(searchOption)
    .addStringOption(runOption)
    .addBooleanOption(publicOption),

  async execute(interaction, { runs }) {
    await deferReplyWithVisibility(interaction);

    const playerName = interaction.options.getString(OPTION.player, true);
    const search = interaction.options.getString(OPTION.search) ?? "";
    const resolved = await runs.resolveRun(interaction.guildId, {
      seed: interaction.options.getString(OPTION.run) ?? undefined,
      refresh: { player: playerName },
    });

    const player = findPlayer(resolved.run, playerName);
    // Sans recherche : les locations à cocher d'abord ; avec une recherche, la pertinence prime.
    const locations = unfinishedFirst(player.locations, (location) => location.checked);
    const matches = fuzzySearch(locations, search, (location) => location.name);
    const { checked, total } = progressOf(player);

    const embed = new EmbedBuilder()
      .setTitle(`📍 Locations de ${player.name}${search ? ` · « ${search} »` : ""}`)
      .setDescription(matches.length ? joinWithinLimit(matches.map(formatLocation)) : "Aucune location ne correspond.")
      .setFooter({ text: `${matches.length} résultat(s) · ${checked}/${total} cochées · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

/** Nom et état seulement : le contenu d'une location n'est jamais révélé. */
function formatLocation(location: Location): string {
  return `${location.checked ? "✅" : "❌"} **${md(location.name)}**`;
}
