const { WebSocketServer } = require('ws');
const { Client, GatewayIntentBits } = require('discord.js');
const { 
    joinVoiceChannel, 
    createAudioPlayer, 
    createAudioResource, 
    AudioPlayerStatus, 
    VoiceConnectionStatus, 
    entersState 
} = require('@discordjs/voice');
const { Readable } = require('stream'); // ¡CRÍTICO PARA LAS DATA URLS!

const PORT = process.env.PORT || 3000;
const wss = new WebSocketServer({ port: PORT });

const sessions = new Map();

wss.on('connection', (ws) => {
    console.log('Nueva conexión de TurboWarp recibida.');

    ws.on('message', async (message) => {
        try {
            const data = JSON.parse(message);

            // 0. Latido para evitar desconexiones de Render
            if (data.action === 'ping') {
                ws.send(JSON.stringify({ type: 'pong' }));
                return;
            }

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
                    sessions.set(ws, { client, connection: null, player: null });
                    ws.send(JSON.stringify({ type: 'ready', username: client.user.tag }));
                    console.log(`Bot conectado: ${client.user.tag}`);
                });

                await client.login(data.token).catch(err => {
                    ws.send(JSON.stringify({ type: 'error', message: 'Token de bot inválido.' }));
                });
            }

            // 2. Unirse a un canal de voz
            if (data.action === 'join_vc') {
                const session = sessions.get(ws);
                if (!session || !session.client) return;

                const guild = session.client.guilds.cache.get(data.guildId);
                if (!guild) {
                    ws.send(JSON.stringify({ type: 'error', message: 'No se encontró el servidor (Guild).' }));
                    return;
                }

                const connection = joinVoiceChannel({
                    channelId: data.channelId,
                    guildId: guild.id,
                    adapterCreator: guild.voiceAdapterCreator,
                    selfDeaf: false
                });

                session.connection = connection;
                ws.send(JSON.stringify({ type: 'vc_joined', channelId: data.channelId }));
            }

            // 3. Reproducir un archivo de audio o URL
            if (data.action === 'play_audio') {
                const session = sessions.get(ws);
                
                if (!session || !session.connection) {
                    ws.send(JSON.stringify({ type: 'error', message: 'El bot no está en un canal de voz.' }));
                    return;
                }

                try {
                    await entersState(session.connection, VoiceConnectionStatus.Ready, 20000);

                    const player = createAudioPlayer();
                    let resource;

                    // PARCHE DE AUDIO: Lógica para leer Data URLs crudos
                    if (data.url.startsWith('data:')) {
                        const base64Data = data.url.split(',')[1];
                        const buffer = Buffer.from(base64Data, 'base64');
                        const stream = Readable.from(buffer);
                        resource = createAudioResource(stream);
                    } else {
                        // Enlace directo normal
                        resource = createAudioResource(data.url); 
                    }

                    player.play(resource);
                    session.connection.subscribe(player);
                    session.player = player;

                    player.on(AudioPlayerStatus.Playing, () => {
                        ws.send(JSON.stringify({ type: 'audio_started' }));
                    });

                    player.on('error', error => {
                        console.error('Error interno del reproductor:', error.message);
                        ws.send(JSON.stringify({ type: 'error', message: 'Error de audio: ' + error.message }));
                    });

                } catch (error) {
                    console.error('Error al intentar reproducir:', error);
                    ws.send(JSON.stringify({ type: 'error', message: 'Falló la conexión de voz al reproducir: ' + error.toString() }));
                }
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
            console.error('Error procesando mensaje:', error);
            ws.send(JSON.stringify({ type: 'error', message: error.toString() }));
        }
    });

    ws.on('close', () => {
        const session = sessions.get(ws);
        if (session) {
            if (session.connection) session.connection.destroy();
            if (session.client) session.client.destroy();
            sessions.delete(ws);
            console.log('Sesión limpiada tras desconexión.');
        }
    });
});

console.log(`Servidor WebSocket de Discord VC iniciado en puerto ${PORT}`);
