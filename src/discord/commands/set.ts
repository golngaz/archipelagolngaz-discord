import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import type { Command } from "./Command.js";
import { autocompleteRunOptions, OPTION } from "./sharedOptions.js";

export const setCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("set")
    .setDescription("Bascule sur le serveur d'une run enregistrée et en fait la run par défaut.")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((option) =>
      option
        .setName(OPTION.run)
        .setDescription("Seed de la run (voir /runs)")
        .setRequired(true)
        .setAutocomplete(true),
    ),

  async execute(interaction, { runs }) {
    // Différée : selectRun attend la fin des opérations en cours sur ce serveur Discord.
    await interaction.deferReply();
    const run = await runs.selectRun(interaction.guildId, interaction.options.getString(OPTION.run, true));
    await interaction.editReply(
      `⭐ Run \`${run.seedName}\` (${run.players.length} joueur(s)) : le serveur interrogé est désormais \`${run.address}\`. ` +
        "Elle reste la run par défaut tant que ce serveur n'héberge pas une autre run (sinon, utilise l'option `run`).",
    );
  },

  autocomplete: autocompleteRunOptions,
};
