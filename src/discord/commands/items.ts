import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import { findPlayer, itemsOf, type ItemSummary } from "../../runs/queries.js";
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

export const itemsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("items")
    .setDescription("Cherche le nom exact des items d'un joueur, et s'ils ont été trouvés (sans dire où).")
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
    const matches = fuzzySearch(itemsOf(resolved.run, player), search, (item) => item.name);
    const complete = matches.filter((item) => item.found === item.count).length;

    const embed = new EmbedBuilder()
      .setTitle(`🎁 Items de ${player.name}${search ? ` · « ${search} »` : ""}`)
      .setDescription(matches.length ? joinWithinLimit(matches.map(formatItem)) : "Aucun item ne correspond.")
      .setFooter({ text: `${matches.length} item(s), ${complete} trouvé(s) · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

function formatItem({ name, count, found }: ItemSummary): string {
  const status = found === count ? "✅" : "❌";
  const copies = count > 1 ? ` ×${count} (${found} trouvé(s))` : "";
  return `${status} **${md(name)}**${copies}`;
}
