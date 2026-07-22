const { WebSocketServer } = require('ws');
const { Client, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, EndBehaviorType } = require('@discordjs/voice');
const prism = require('prism-media');

const PORT = process.env.PORT || 3000;
const wss = new WebSocketServer({ port: PORT });

// Mapa para gestionar múltiples bots simultáneamente sin que se crucen
const sessions = new Map();

wss.on('connection', (ws) => {
    console.log('Nueva conexión de TurboWarp');

    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);

            // 1. Iniciar sesión con el token del usuario
            if (data.action === 'login') {
                const client = new Client({
                    intents: [
                        GatewayIntentBits.Guilds, 
                        GatewayIntentBits.GuildVoiceStates,
                        GatewayIntentBits.GuildMessages
                    ]
                });

                client.once('ready', () => {
                    sessions.set(ws, { client, connection: null, player: null, receiver: null });
                    ws.send(JSON.stringify({ type: 'ready', username: client.user.tag }));
                });

                await client.login(data.token).catch(err => {
                    ws.send(JSON.stringify({ type: 'error', message: 'Token de bot inválido o rechazado por la API oficial' }));
                });
            }

            // 2. Unirse a un canal de voz
            if (data.action === 'join_vc') {
                const session = sessions.get(ws);
                if (!session || !session.client) return;

                const guild = session.client.guilds.cache.get(data.guildId);
                if (!guild) return;

                const connection = joinVoiceChannel({
                    channelId: data.channelId,
                    guildId: guild.id,
                    adapterCreator: guild.voiceAdapterCreator,
                    selfDeaf: false // Importante para poder escuchar
                });

                session.connection = connection;
                ws.send(JSON.stringify({ type: 'vc_joined', channelId: data.channelId }));
            }

            // 3. Reproducir un archivo de audio o URL
            if (data.action === 'play_audio') {
                const session = sessions.get(ws);
                if (!session || !session.connection) return;

                const player = createAudioPlayer();
                // data.url puede ser un enlace .mp3 directo
                const resource = createAudioResource(data.url); 

                player.play(resource);
                session.connection.subscribe(player);
                session.player = player;

                player.on(AudioPlayerStatus.Playing, () => {
                    ws.send(JSON.stringify({ type: 'audio_started' }));
                });
            }

            // 4. Salir del canal
            if (data.action === 'leave_vc') {
                 const session = sessions.get(ws);
                 if (session && session.connection) {
                     session.connection.destroy();
                     session.connection = null;
                     ws.send(JSON.stringify({ type: 'vc_left' }));
                 }
            }

        } catch (error) {
            ws.send(JSON.stringify({ type: 'error', message: error.toString() }));
        }
    });

    // Limpieza automática cuando se cierra la pestaña en TurboWarp
    ws.on('close', () => {
        const session = sessions.get(ws);
        if (session) {
            if (session.connection) session.connection.destroy();
            if (session.client) session.client.destroy();
            sessions.delete(ws);
        }
    });
});

console.log(`Servidor WebSocket de Discord VC iniciado en puerto ${PORT}`);
