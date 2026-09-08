require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const { startHttpServer } = require('./utils/httpServer');

const { DISCORD_TOKEN } = process.env;

if (!DISCORD_TOKEN) {
    console.error('❌ Falta la variable de entorno DISCORD_TOKEN. Configúrala en Render (Environment) o en tu .env local.');
    process.exit(1);
}

// ==========================================================
// Intents: los mismos que ya usa el panel web, para que ambos
// proyectos vean exactamente la misma información (presencias,
// miembros, voz, typing, contenido de mensajes).
//
// GUILD_MEMBERS y GUILD_PRESENCES son PRIVILEGIADOS: hay que
// activarlos a mano en el Developer Portal de Discord
// (tu app -> Bot -> Privileged Gateway Intents) o el bot no podrá
// conectarse (Discord cierra la conexión con el código 4014).
// ==========================================================
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildMessageTyping,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.DirectMessageTyping,
        GatewayIntentBits.MessageContent,
    ],
    // Necesario para recibir eventos de DMs de forma fiable
    // (sin esto, discord.js no siempre "sabe" en qué canal
    // buscar cuando el objeto no está en caché).
    partials: [Partials.Channel, Partials.Message, Partials.Reaction],
});

// ==========================================================
// Carga dinámica de comandos: cada archivo en /commands exporta
// { data, execute }. Esto evita tener que registrar cada comando
// a mano en este archivo cada vez que se agrega uno nuevo.
// ==========================================================
client.commands = new Collection();
const commandsPath = path.join(__dirname, 'commands');
for (const file of fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'))) {
    const command = require(path.join(commandsPath, file));
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
    } else {
        console.warn(`⚠️  El comando en ${file} no exporta "data" y "execute" correctamente; se omitió.`);
    }
}

// ==========================================================
// Carga dinámica de eventos: cada archivo en /events exporta
// { name, once?, execute }.
// ==========================================================
const eventsPath = path.join(__dirname, 'events');
for (const file of fs.readdirSync(eventsPath).filter(f => f.endsWith('.js'))) {
    const event = require(path.join(eventsPath, file));
    if (event.once) {
        client.once(event.name, (...args) => event.execute(...args));
    } else {
        client.on(event.name, (...args) => event.execute(...args));
    }
}

// Evita que un error no controlado en cualquier parte del bot
// tumbe todo el proceso en Render; solo lo dejamos en el log.
process.on('unhandledRejection', (err) => console.error('Promesa rechazada sin manejar:', err));
process.on('uncaughtException', (err) => console.error('Excepción no capturada:', err));

startHttpServer(client);
client.login(DISCORD_TOKEN);
