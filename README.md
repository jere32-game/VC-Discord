# Bot de Discord — moderación, botones y voz

Bot completo con comandos slash de moderación, manejo de botones, y
la capacidad de unirse a canales de voz y grabar audio. Pensado para
desplegarse en [Render](https://render.com).

## 1. Antes de nada: configura tu aplicación en Discord

1. Ve al [Developer Portal](https://discord.com/developers/applications) y
   entra a tu aplicación (o crea una nueva).
2. Pestaña **Bot** → copia el **Token** (botón "Reset Token" si nunca lo
   guardaste). Esto va en `DISCORD_TOKEN`.
3. En la misma pestaña **Bot**, baja hasta **Privileged Gateway Intents**
   y activa:
   - ✅ **Server Members Intent**
   - ✅ **Presence Intent**

   Sin esto activado, el bot **no podrá conectarse** — Discord cierra la
   conexión con el código de error 4014. Esto es exactamente el mismo
   requisito que ya tenías que cumplir para el panel web.
4. Pestaña **General Information** → copia el **Application ID**. Esto va
   en `DISCORD_CLIENT_ID`.
5. Pestaña **OAuth2 → URL Generator**:
   - Scopes: `bot` y `applications.commands`
   - Bot Permissions (mínimo recomendado): `Administrator` si quieres
     usar los comandos de moderación sin fricción (banear, expulsar,
     aislar, gestionar roles todos requieren esto, igual que en el
     panel web), o selecciona permisos individuales si prefieres algo
     más granular.
   - Copia la URL generada al final y ábrela para invitar el bot a tu
     servidor.

## 2. Instalación local (opcional, para probar antes de desplegar)

```bash
npm install
cp .env.example .env
# Edita .env y pon tu DISCORD_TOKEN y DISCORD_CLIENT_ID
npm run deploy-commands   # registra los comandos slash ante Discord
npm start                  # arranca el bot
```

## 3. Desplegar en Render

### Opción A: Blueprint (recomendado, un clic)

1. Sube esta carpeta a un repositorio de GitHub (ver sección 4).
2. En Render: **New +** → **Blueprint**.
3. Conecta el repositorio. Render detecta `render.yaml` automáticamente.
4. Te pedirá rellenar `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` y
   `DISCORD_GUILD_ID` (esta última es opcional, ver abajo). Complétalos
   y confirma.
5. Render instala dependencias y arranca el bot solo.

### Opción B: Web Service manual

1. **New +** → **Web Service** → conecta tu repo.
2. Runtime: **Node**
3. Build Command: `npm install`
4. Start Command: `npm start`
5. En **Environment**, agrega las variables:
   - `DISCORD_TOKEN`
   - `DISCORD_CLIENT_ID`
   - `DISCORD_GUILD_ID` (opcional)

### Después del primer deploy: registra los comandos slash

Registrar los comandos es un paso **aparte** de arrancar el bot. Tienes
dos formas de hacerlo:

- **Desde tu PC** (más simple): corre `npm run deploy-commands`
  localmente, usando el mismo token. Solo hace falta hacerlo una vez
  (o cada vez que cambies un comando).
- **Desde Render**: pestaña **Shell** de tu servicio → ejecuta
  `npm run deploy-commands`.

Si pusiste `DISCORD_GUILD_ID` (el ID de un servidor tuyo), los comandos
aparecen ahí al instante — ideal mientras pruebas. Si lo dejas vacío,
se registran globalmente y pueden tardar hasta 1 hora en aparecer en
todos los servidores donde esté el bot.

## 4. Subir esto a GitHub (si aún no lo tienes ahí)

```bash
git init
git add .
git commit -m "Bot inicial"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPO.git
git push -u origin main
```

El `.gitignore` ya excluye `node_modules/`, tu `.env` real y las
grabaciones de voz, así que no se sube nada sensible ni pesado por
accidente.

## 5. Comandos disponibles

| Comando | Qué hace | Requiere que el bot tenga Administrator |
|---|---|---|
| `/abandonar-servidor [servidor_id]` | El bot abandona el servidor actual o uno indicado por ID | No (solo `Manage Server` de quien lo usa) |
| `/banear <usuario> [razon]` | Banea a un miembro | Sí |
| `/expulsar <usuario> [razon]` | Expulsa (kick) a un miembro | Sí |
| `/aislar <usuario> <minutos> [razon]` | Timeout; usa `0` minutos para quitarlo | Sí |
| `/rol <usuario> <rol> <asignar\|quitar>` | Asigna o quita un rol | Sí |
| `/unirse-voz [canal]` | El bot se une a un canal de voz y empieza a grabar a quien hable | No |
| `/salir-voz` | El bot sale del canal de voz | No |
| `/panel-botones` | Envía un mensaje de ejemplo con botones interactivos | No |

Igual que en el panel web, los comandos de moderación verifican en
código que el bot tenga permiso de **Administrador** en ese servidor
antes de intentar nada — si no lo tiene, responden con un mensaje
claro en vez de fallar a medias.

## 6. Sobre la voz: qué es realista y qué no

- `/unirse-voz` conecta al bot a un canal y **graba** el audio de cada
  persona que hable, como archivos `.pcm` (audio crudo) dentro de
  `/recordings`. Esto es la base técnica real de "escuchar a la gente".
- Esto **no transcribe a texto por sí solo**. Discord no ofrece
  transcripción integrada; para pasar de audio a texto hace falta un
  servicio externo de reconocimiento de voz (Speech-to-Text) con su
  propia API key — dejé la integración explicada paso a paso en
  `services/transcription.js`, sin conectar, para que decidas tú si
  quieres dar ese paso y con qué proveedor.
- La propia documentación oficial de `@discordjs/voice` advierte:
  *"Audio receive is not documented by Discord so stable support is
  not guaranteed"* — funciona hoy y lo usan bots reales de
  transcripción, pero no es una API oficialmente garantizada por
  Discord a largo plazo.
- **Nota sobre Render y el plan gratuito**: el plan free de Render
  "duerme" el servicio tras un rato sin tráfico HTTP entrante. El bot
  de Discord en sí no genera ese tipo de tráfico, así que en el plan
  gratuito puede desconectarse tras un periodo de inactividad. Para un
  bot que necesite estar conectado 24/7 de forma confiable (incluida
  la voz), vas a necesitar un plan de pago de Render con "Health
  checks" o mantenerlo despierto con un ping externo periódico a la
  ruta `/health` que ya incluye este proyecto.

## 7. Sobre "interactuar con botones de otros bots"

Esto merece una aclaración honesta. Hay dos cosas muy distintas que
suenan parecido:

- ✅ **Lo que este bot SÍ hace** (`events/interactionCreate.js`): recibe
  y responde a **cualquier botón** que le llegue por el evento
  `interactionCreate`, sin importar qué bot o usuario creó el mensaje
  original. Esto es exactamente para lo que existe la API de
  componentes de Discord, y es lo que hacen bots de tickets, roles por
  reacción, encuestas, etc. El ejemplo con `/panel-botones` funciona
  así.

- ❌ **Lo que ningún bot legítimo puede hacer**: "pulsar" mediante
  código un botón que pertenece a un mensaje de **otro** bot o usuario,
  simulando el clic. Discord no expone esa acción a bots normales
  (con token `Bot ...`); las herramientas que prometen esto
  (`discord.js-selfbot-v13` y similares) funcionan haciéndose pasar
  por una cuenta de **usuario** real, no por un bot registrado, y sus
  propios repositorios advierten explícitamente que esto **viola los
  Términos de Servicio de Discord** y puede terminar en el baneo de la
  cuenta. No se incluyó nada de esto aquí a propósito.

## 8. Estructura del proyecto

```
discord-bot-server/
├── server.js              # Punto de entrada: arma el cliente y arranca todo
├── deploy-commands.js      # Registra los comandos slash ante Discord (correr aparte)
├── render.yaml             # Configuración de despliegue (Blueprint de Render)
├── package.json
├── .env.example             # Plantilla de variables de entorno
├── commands/                 # Un archivo por comando slash
├── events/                   # Un archivo por evento de discord.js
├── utils/
│   ├── permissions.js       # Verificación de permisos del bot
│   ├── voiceManager.js       # Unirse/salir de voz, grabar audio
│   └── httpServer.js         # Servidor Express mínimo (requisito de Render)
├── services/
│   └── transcription.js      # Guía sin conectar para voz-a-texto
└── recordings/                # Audio grabado (no se sube a git)
```
