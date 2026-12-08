import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import type { Command } from "./Command.js";
import { autocompleteRunOptions, OPTION } from "./sharedOptions.js";

export const removeCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("remove")
    .setDescription("Supprime une run enregistrée et toutes ses données.")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((option) =>
      option
        .setName(OPTION.run)
        .setDescription("Seed de la run à supprimer (voir /runs)")
        .setRequired(true)
        .setAutocomplete(true),
    ),

  async execute(interaction, { runs }) {
    // Différée : removeRun attend la fin des opérations en cours et vérifie si la run est en ligne.
    await interaction.deferReply();
    const { run, wasDefault } = await runs.removeRun(interaction.guildId, interaction.options.getString(OPTION.run, true));
    await interaction.editReply(
      `🗑️ Run \`${run.seedName}\` (${run.players.length} joueur(s), \`${run.address}\`) supprimée.` +
        (wasDefault ? "\nC'était la run par défaut : choisis-en une autre avec `/set` si besoin." : ""),
    );
  },

  autocomplete: autocompleteRunOptions,
};
