// ==========================================================
// Este script REGISTRA los comandos slash ante Discord.
// Es un paso aparte de arrancar el bot: Discord necesita saber
// que existen los comandos antes de que aparezcan al escribir "/"
// en el cliente. Se ejecuta con:
//
//     npm run deploy-commands
//
// Hazlo una vez después de crear un comando nuevo, o cada vez que
// cambies el nombre/descripción/opciones de uno existente. No hace
// falta correrlo en cada arranque del bot.
// ==========================================================

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { REST, Routes } = require('discord.js');

const { DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
    console.error('❌ Faltan DISCORD_TOKEN o DISCORD_CLIENT_ID en las variables de entorno.');
    process.exit(1);
}

const commands = [];
const commandsPath = path.join(__dirname, 'commands');
const commandFiles = fs.readdirSync(commandsPath).filter(file => file.endsWith('.js'));

for (const file of commandFiles) {
    const command = require(path.join(commandsPath, file));
    if ('data' in command && 'execute' in command) {
        commands.push(command.data.toJSON());
    } else {
        console.warn(`⚠️  El archivo ${file} no tiene "data" o "execute" y se omitió.`);
    }
}

const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
    try {
        console.log(`🔄 Registrando ${commands.length} comando(s) slash...`);

        const route = DISCORD_GUILD_ID
            ? Routes.applicationGuildCommands(DISCORD_CLIENT_ID, DISCORD_GUILD_ID)
            : Routes.applicationCommands(DISCORD_CLIENT_ID);

        const data = await rest.put(route, { body: commands });

        console.log(`✅ ${data.length} comando(s) registrado(s) correctamente.`);
        if (DISCORD_GUILD_ID) {
            console.log(`   (Registrados solo en el servidor ${DISCORD_GUILD_ID} — aparecen al instante.)`);
        } else {
            console.log('   (Registrados globalmente — pueden tardar hasta 1 hora en aparecer en todos los servidores.)');
        }
    } catch (err) {
        console.error('❌ Error registrando comandos:', err);
        process.exit(1);
    }
})();
