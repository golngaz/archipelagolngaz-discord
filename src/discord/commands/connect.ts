import { InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";
import { ServerAddress } from "../../archipelago/ServerAddress.js";
import { joinWithinLimit, md } from "../format.js";
import type { Command } from "./Command.js";

/** Limite de caractères d'un message Discord. */
const DISCORD_MESSAGE_LIMIT = 2000;

export const connectCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("connect")
    .setDescription("Configure le serveur Archipelago et enregistre la run en cours.")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((option) =>
      option
        .setName("address")
        .setDescription("Adresse du serveur, au format hôte:port (ex. archipelago.gg:38281)")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName("slot")
        .setDescription("Nom d'un slot de la run : sert à s'authentifier pour découvrir tous les joueurs")
        .setRequired(true),
    )
    .addStringOption((option) =>
      option.setName("password").setDescription("Mot de passe de la room, si nécessaire").setRequired(false),
    ),

  async execute(interaction, { runs }) {
    const address = ServerAddress.parse(interaction.options.getString("address", true));

    // Éphémère : le mot de passe éventuel ne doit pas apparaître. Différée : l'extraction peut être longue.
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const run = await runs.configure(interaction.guildId, {
      address: address.toString(),
      slot: interaction.options.getString("slot", true),
      password: interaction.options.getString("password") ?? undefined,
    });

    const header = `✅ Serveur \`${address}\` configuré.\nRun \`${run.seedName}\` enregistrée : ${run.players.length} joueur(s).`;
    const players = run.players.map((player) => `- **${md(player.name)}** (${md(player.game)})`);
    await interaction.editReply(`${header}\n${joinWithinLimit(players, DISCORD_MESSAGE_LIMIT - header.length - 1)}`);
  },
};
