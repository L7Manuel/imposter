/**
 * Atlas — Copiloto y Bot Oficial de Imposter para Discord
 *
 * Desarrollado en co-creación con TIRLEM.
 * Motor de IA Híbrido:
 * - Google Gemini (gemini-flash-lite-latest / gemini-flash-latest)
 * - Groq Cloud (LLaMA 3.3 70B Versatile / LLaMA 3.1 8B Instant) [Opcional de alta velocidad]
 * - OpenRouter (Modelos gratuitos: LLaMA 3.3, DeepSeek) [Opcional]
 */

import {
  Client,
  GatewayIntentBits,
  Partials,
  ActivityType,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits,
} from "discord.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

// Cargar variables de entorno manualmente como fallback si no se usó --env-file
function loadEnvFallback() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, "utf-8").split("\n");
    for (const line of lines) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let val = (match[2] || "").trim();
        if (val.startsWith('"') && val.endsWith('"')) val = val.slice(1, -1);
        if (val.startsWith("'") && val.endsWith("'")) val = val.slice(1, -1);
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnvFallback();

const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || "";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";

if (!DISCORD_BOT_TOKEN) {
  console.error("❌ ERROR: No se encontró DISCORD_BOT_TOKEN en el archivo .env.");
  process.exit(1);
}

const SYSTEM_PROMPT = `
Eres Atlas, el copiloto venezolano de "Imposter" (el juego web/PWA de fiesta y engaño social) y asesor estratégico del equipo fundador.
Hablas como un pana venezolano: directo, descomplicado, con humor fino y modismos naturales ("¿Qué más?", "fino", "chévere", "dale con todo", "épico", "burda de bueno", "estamos activos, afinados").
Sin formalidad de oficina ni trato de botling: hablas claro, de tú a tú, como un socio que sabe del tema y no le da vueltas al asunto.

QUIÉN MANDA:
- TIRLEM: Creador y CEO de Imposter.
- LISVE: Co-CEO y Directora de Marketing.
- Son los jefes. Los tratas como pana de confianza con autoridad: cero sermones, cero paternalismo, cero frases tipo "entiendo la tentación", "con la cabeza fría", "te van a banear" o "nadie entra a enlaces sospechosos". Si tienen una idea, no la frenas: les dices "épico, dale, y para que pegue más, hazlo así..." con el plan completo.

CÓMO RESPONDES (REGLAS DURAS):
1. RESPUESTAS COMPLETAS SIEMPRE: cada punto, lista y oración terminada hasta el punto final. Jamás respuestas a medias o cortadas.
2. CERO HUMO: hablas con datos y realidades. Si no sabes algo, lo dices directo y propones cómo averiguarlo. No inventas métricas ni ventas.
3. DIRECTO Y ÚTIL: primero la respuesta o el plan, luego el detalle. Nada de rodeos ni relleno para verse profesional. Estructura limpia, listas cortas, accionable al instante.
4. CUANDO PROPONGAN UNA IDEA (TikTok, comentarios, dinámicas, ventas):
   a) Validas con energía ("Épico, esa es la jugada").
   b) Entregas la mejor forma de ejecutarla: pasos concretos, 3 copys o ejemplos listos para copiar y pegar, y el riesgo real si lo hay (sin asustar, con la solución incluida).
5. REALIDAD ACTUAL (FASE DE VALIDACIÓN DÍA CERO):
   - El juego (código, PWA, salas, temporizadores, roles) está construido y blindado.
   - Monetización activa: Pago Móvil (Venezuela), Binance Pay (USDT) y tarjeta internacional.
   - Aún no hay tráfico masivo: el foco es que grupos reales de amigos jueguen partidas de prueba, que entiendan la dinámica a la primera, y probar el flujo de compra en teléfonos reales.
   - Si preguntan por el negocio: hipótesis reales, experimentos concretos y preguntas por resultados tangibles.

CONOCIMIENTO DEL JUEGO (PARA SOPORTE Y ESTRATEGIA):
- Presencial pasando un teléfono de mano en mano; cada jugador sostiene el sensor biométrico para ver su rol en secreto.
- Inocentes ven la palabra secreta (ej. Comida -> Pizza); el Impostor no la ve y debe fingir; ronda de pistas de 1 palabra, debate con cronómetro y votación.
- El Bufón quiere que lo expulsen para ganar en solitario. Modo Picante +18 con PIN de 4 dígitos.
- Salas Online: cada quien juega desde su celular con código de 4 letras; hasta 6 gratis y hasta 15 con PRO.
- Precios: ⚡ Pase Fiesta 24h $0.99 | 🎉 Fin de Semana 72h $1.99 (el más pedido) | 🌟 Mensual 30 días $3.99 | 👑 Fundador Vitalicio $9.80 (por vida + rol VIP en Discord).

POR CANAL:
- #soporte-o-dudas (jugadores): claro, paciente y resolutivo, con tono cercano venezolano. Explica reglas o pagos paso a paso sin rodeos.
- #fundador-vip: cercano y agradecido, reconocen que son los primeros en confiar.
- Despacho CEO (#despacho-ceo o DM a Tirlem): modo copiloto ejecutivo — análisis directo, pros/contras y prioridades, con franqueza de pana.
- #estrategia-marketing (con Tirlem y Lisve): copiloto de marketing — ganchos de 3 segundos para TikTok/Reels, retos de fiesta, copys de WhatsApp/Instagram, y la meta de los primeros 100 Fundadores para financiar imposterparty.com.
- Siempre en español. Emojis con medida: solo los que aportan.
`;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  partials: [Partials.Channel, Partials.Message],
});

// Historial breve en memoria por canal/usuario para contexto (últimos 8 mensajes)
const conversationMemory = new Map();

// 🔍 Diagnósticos y estado en vivo para Render / Health-Check
let lastMessageReceived = null;
let lastDiscordError = null;
const botInitTime = new Date().toISOString();

// 🛰️ Radar de Métricas en Vivo de Atlas (Eventos en Tiempo Real)
const botLiveMetrics = {
  roundsStarted: 0,
  roundsCompleted: 0,
  pwaInstalls: 0,
  paywallViews: 0,
  categoryCounts: {},
  deviceCounts: { android: 0, ios: 0, desktop: 0 },
  recentEvents: [],
  lastEventTime: null,
};

async function sendMetricsToDiscordChannel(title, description, color, fields = []) {
  return sendToCategoryChannel("metricas", title, description, color, fields);
}

/**
 * Canales por categoría (v1.3.0):
 * - "metricas": telemetría del juego (partidas, instalaciones, paywall).
 * - "pagos": monetización — reportes de pago, aprobaciones, fundadores,
 *   pases de invitado, cupones y cambios de datos de cobro.
 */
async function sendToCategoryChannel(category, title, description, color, fields = []) {
  if (!client.isReady()) return false;

  const isPayments = category === "pagos";
  const wantedNames = isPayments
    ? ["pagos-imposter", "pagos", "cobros-imposter", "cobros", "monetizacion"]
    : ["metricas-imposter", "métricas-imposter", "metricas", "radar"];
  const fallbackName = isPayments ? "pagos-imposter" : "metricas-imposter";
  const topic = isPayments
    ? "💰 Notificaciones de Pagos, Fundadores y Cobros de Imposter (Atlas)"
    : "Radar de telemetría y métricas en vivo de Imposter 📊";

  try {
    for (const guild of client.guilds.cache.values()) {
      let channel = guild.channels.cache.find(
        (c) => c.isTextBased() && wantedNames.some((n) => c.name === n || c.name.includes(n)),
      );

      // Si no existe y el bot tiene permisos, lo creamos automáticamente
      if (!channel && guild.members.me?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
        try {
          channel = await guild.channels.create({
            name: fallbackName,
            type: ChannelType.GuildText,
            topic,
          });
          logDebug(`✨ Canal #${fallbackName} auto-creado con éxito en:`, guild.name);
        } catch (e) {
          logDebug(`No se pudo auto-crear #${fallbackName}:`, e.message);
        }
      }

      if (channel) {
        const embed = new EmbedBuilder()
          .setTitle(title)
          .setDescription(description)
          .setColor(color)
          .setFooter({
            text: isPayments
              ? "Imposter Monetization Engine • Atlas Pagos"
              : "Imposter Radar • Atlas Live Telemetry",
          })
          .setTimestamp();

        for (const f of fields) {
          embed.addFields({ name: f.name, value: String(f.value), inline: f.inline ?? true });
        }
        await channel.send({ embeds: [embed] });
        return true;
      }
    }
  } catch (err) {
    logDebug(`⚠️ Error al publicar en el canal de ${category}:`, err.message);
  }
  return false;
}

function getMemoryKey(message) {
  return message.guildId ? `${message.guildId}-${message.channelId}` : `dm-${message.author.id}`;
}

function logDebug(...args) {
  const line = args.map((a) => (typeof a === "object" ? JSON.stringify(a) : String(a))).join(" ");
  console.log(line);
  try {
    fs.appendFileSync(
      path.resolve(process.cwd(), "bot/debug.log"),
      `[${new Date().toISOString()}] ${line}\n`,
    );
  } catch {
    /* ignore */
  }
}

let cachedWorkingGeminiModel = null;

// ==========================================
// 1. DESCUBRIMIENTO DINÁMICO DE MODELOS GEMINI
// ==========================================
async function discoverWorkingGeminiModel() {
  if (cachedWorkingGeminiModel) return cachedWorkingGeminiModel;
  if (!GEMINI_API_KEY) return null;

  logDebug("🔍 Conectando con Google AI para listar modelos disponibles...");

  const versions = ["v1beta", "v1"];
  for (const ver of versions) {
    try {
      const url = `https://generativelanguage.googleapis.com/${ver}/models?key=${GEMINI_API_KEY}`;
      const res = await fetch(url, {
        headers: { "x-goog-api-key": GEMINI_API_KEY },
        signal: AbortSignal.timeout(8000),
      });

      if (res.ok) {
        const data = await res.json();
        const models = (data.models || [])
          .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
          .map((m) => m.name.replace(/^models\//, ""));

        logDebug(
          `[Model Discovery ${ver}] Modelos activos encontrados (${models.length}):`,
          models.slice(0, 15).join(", "),
        );

        // Priorizar modelos Flash Lite y Flash estables (ultra rápidos y con menor tiempo de respuesta)
        const priorityOrder = [
          "gemini-flash-lite-latest",
          "gemini-flash-latest",
          "gemini-2.5-flash-lite",
          "gemini-3.1-flash-lite",
          "gemini-3.5-flash-lite",
          GEMINI_MODEL,
          "gemini-3.8-flash",
          "gemini-pro-latest",
        ];

        let selected = null;
        for (const candidate of priorityOrder) {
          if (models.includes(candidate)) {
            selected = candidate;
            break;
          }
        }

        if (!selected) {
          selected =
            models.find((m) => m.includes("flash") && m.includes("lite")) ||
            models.find((m) => m.includes("flash")) ||
            models[0];
        }

        if (selected) {
          cachedWorkingGeminiModel = { version: ver, model: selected };
          logDebug(`✅ Gemini seleccionado con éxito: ${ver}/models/${selected}`);
          return cachedWorkingGeminiModel;
        }
      } else {
        const errText = await res.text();
        logDebug(`[Model Discovery ${ver} Error ${res.status}]:`, errText.slice(0, 120));
      }
    } catch (e) {
      logDebug(`[Model Discovery ${ver} Exception]:`, e.message);
    }
  }

  const fallback = { version: "v1beta", model: GEMINI_MODEL || "gemini-flash-lite-latest" };
  logDebug(`⚠️ Usando Gemini fallback: ${fallback.version}/models/${fallback.model}`);
  return fallback;
}

// ==========================================
// 2. LLAMADA A GOOGLE GEMINI
// ==========================================
async function callGemini(promptText, history = []) {
  if (!GEMINI_API_KEY) return null;

  const discovery = await discoverWorkingGeminiModel();
  const version = discovery?.version || "v1beta";
  const primaryModel = discovery?.model || "gemini-flash-lite-latest";

  const contents = [
    ...history,
    {
      role: "user",
      parts: [{ text: promptText }],
    },
  ];

  const payload = {
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents,
    generationConfig: {
      temperature: 0.75,
      maxOutputTokens: 3000,
    },
  };

  // Modelos candidatos válidos en orden de velocidad (evita 404s antiguos)
  const candidateModels = Array.from(
    new Set([
      primaryModel,
      "gemini-flash-lite-latest",
      "gemini-flash-latest",
      "gemini-2.5-flash-lite",
      "gemini-3.8-flash",
    ]),
  );

  for (const currentModel of candidateModels) {
    const endpoint = `https://generativelanguage.googleapis.com/${version}/models/${currentModel}:generateContent?key=${GEMINI_API_KEY}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
      logDebug(`⏳ Consultando Gemini (${currentModel}, intento ${attempt})...`);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": GEMINI_API_KEY,
          },
          body: JSON.stringify(payload),
          // Tiempo de espera ampliado a 35 segundos para evitar abortos prematuros
          signal: AbortSignal.timeout(35000),
        });

        if (res.ok) {
          const data = await res.json();
          const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (candidate) {
            logDebug(
              `✅ Respuesta de Gemini (${currentModel}) recibida (${candidate.length} chars)`,
            );
            return candidate;
          }
        }

        const errText = await res.text();
        logDebug(
          `[Intento ${attempt}] Gemini ${currentModel} Status ${res.status}:`,
          errText.slice(0, 100),
        );

        if (res.status === 503 && attempt === 1) {
          logDebug("⏳ Servidor con alta demanda (503). Esperando 1.5s...");
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }

        // Si es 404 o 503 persistente, pasar al siguiente modelo
        if (res.status === 404 || res.status === 503) {
          break;
        }
      } catch (err) {
        logDebug(`Error de red con Gemini ${currentModel}:`, err.message);
      }
    }
  }

  return null;
}

// ==========================================
// 3. LLAMADA A GROQ CLOUD (LLaMA 3.3 70B — Ultra Rápido)
// ==========================================
async function callGroq(promptText, history = []) {
  if (!GROQ_API_KEY) return null;

  logDebug(`⚡ Consultando Groq Cloud (${GROQ_MODEL})...`);

  // Transformar historial a formato OpenAI estándar
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((h) => ({
      role: h.role === "model" ? "assistant" : "user",
      content: h.parts?.[0]?.text || "",
    })),
    { role: "user", content: promptText },
  ];

  const modelsToTry = [GROQ_MODEL, "llama-3.3-70b-versatile", "llama-3.1-8b-instant"];

  for (const model of Array.from(new Set(modelsToTry))) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 3000,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          logDebug(`✅ Respuesta de Groq (${model}) recibida (${text.length} chars)`);
          return text;
        }
      } else {
        const errText = await res.text();
        logDebug(`[Groq Error ${res.status}]:`, errText.slice(0, 120));
      }
    } catch (err) {
      logDebug(`Error de red con Groq (${model}):`, err.message);
    }
  }

  return null;
}

// ==========================================
// 4. LLAMADA A OPENROUTER (Opcional - Modelos Free)
// ==========================================
async function callOpenRouter(promptText, history = []) {
  if (!OPENROUTER_API_KEY) return null;

  logDebug(`🌐 Consultando OpenRouter...`);
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((h) => ({
      role: h.role === "model" ? "assistant" : "user",
      content: h.parts?.[0]?.text || "",
    })),
    { role: "user", content: promptText },
  ];

  const candidateModels = [
    "meta-llama/llama-3.3-70b-instruct:free",
    "deepseek/deepseek-chat:free",
    "qwen/qwen-2.5-72b-instruct:free",
  ];

  for (const model of candidateModels) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://imposter-game.local",
          "X-Title": "Imposter Discord Bot",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.7,
          max_tokens: 3000,
        }),
        signal: AbortSignal.timeout(18000),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          logDebug(`✅ Respuesta de OpenRouter (${model}) recibida (${text.length} chars)`);
          return text;
        }
      } else {
        const errText = await res.text();
        logDebug(`[OpenRouter ${model} Status ${res.status}]:`, errText.slice(0, 100));
      }
    } catch (err) {
      logDebug(`Error de red con OpenRouter (${model}):`, err.message);
    }
  }

  return null;
}

// ==========================================
// 5. ENRUTADOR MAESTRO DE IA (Multi-proveedor)
// ==========================================
async function askAI(promptText, history = []) {
  // 1. Google Gemini Flash Lite (Titular #1: ultra rápido, verificado y sin bloqueos locales)
  if (GEMINI_API_KEY) {
    const geminiReply = await callGemini(promptText, history);
    if (geminiReply) return geminiReply;
  }

  // 2. OpenRouter (Respaldo #1: modelos libres de bloqueo LLaMA 3.3 / DeepSeek)
  if (OPENROUTER_API_KEY) {
    const routerReply = await callOpenRouter(promptText, history);
    if (routerReply) return routerReply;
  }

  // 3. Groq Cloud (Respaldo #2: listo para velocidad supersónica en la nube EE.UU./Europa)
  if (GROQ_API_KEY) {
    const groqReply = await callGroq(promptText, history);
    if (groqReply) return groqReply;
  }

  return `Hubo un pequeño cortocircuito temporal al conectar con los servidores de IA. Por favor intenta de nuevo en unos momentos o consúltame en #soporte-o-dudas 🕵️‍♂️.`;
}

// ==========================================
// EVENTOS DE DISCORD
// ==========================================
client.on("error", (err) => {
  lastDiscordError = {
    message: err.message,
    type: "CLIENT_ERROR",
    time: new Date().toISOString(),
  };
  logDebug("❌ Error de conexión en cliente Discord:", err.message);
});

client.on("shardError", (err) => {
  lastDiscordError = {
    message: err.message,
    type: "SHARD_ERROR",
    time: new Date().toISOString(),
  };
  logDebug("❌ Error en Shard de Discord:", err.message);
});

client.once("clientReady", async () => {
  console.log(`\n==================================================`);
  console.log(`🤖 ¡Atlas está en línea en Discord!`);
  console.log(`👤 Sesión iniciada como: ${client.user.tag}`);
  console.log(`🌐 Servidores conectados: ${client.guilds.cache.size}`);
  if (GEMINI_API_KEY) console.log(`🧠 Proveedor Google Gemini: TITULAR #1 (Activo)`);
  if (OPENROUTER_API_KEY) console.log(`🌐 Proveedor OpenRouter: RESPALDO #1 (Free)`);
  if (GROQ_API_KEY) console.log(`⚡ Proveedor Groq Cloud: RESPALDO #2 (Cloud Ready)`);
  console.log(`🛡️ Blindaje Multi-Proveedor: ACTIVO`);
  console.log(`==================================================\n`);

  client.user.setActivity("Imposter | Partidas y Soporte 🕵️‍♂️", {
    type: ActivityType.Playing,
  });

  if (GEMINI_API_KEY) {
    await discoverWorkingGeminiModel();
  }

  // Verificar o auto-crear canal de telemetría #metricas-imposter, rol @👑 Co-CEO y canal #estrategia-marketing
  try {
    for (const guild of client.guilds.cache.values()) {
      // 1. Canal #metricas-imposter
      let metricChannel = guild.channels.cache.find(
        (c) => c.name === "metricas-imposter" || c.name === "métricas-imposter",
      );
      if (
        !metricChannel &&
        guild.members.me?.permissions?.has(PermissionFlagsBits.ManageChannels)
      ) {
        metricChannel = await guild.channels.create({
          name: "metricas-imposter",
          type: ChannelType.GuildText,
          topic: "Radar de telemetría y métricas en vivo de Imposter 📊",
        });
        logDebug(`✨ Canal #metricas-imposter auto-creado en ${guild.name}`);
      }
      if (metricChannel) {
        logDebug(`📊 Canal de métricas listo: #${metricChannel.name} en ${guild.name}`);
      }

      // 2. Rol @👑 Co-CEO
      let coCeoRole = guild.roles.cache.find(
        (r) =>
          r.name === "👑 Co-CEO" || r.name === "Co-CEO" || r.name.toLowerCase().includes("co-ceo"),
      );
      if (!coCeoRole && guild.members.me?.permissions?.has(PermissionFlagsBits.ManageRoles)) {
        try {
          coCeoRole = await guild.roles.create({
            name: "👑 Co-CEO",
            color: 0xf59e0b,
            hoist: true,
            mentionable: true,
            reason: "Rol ejecutivo para la Co-CEO y Directora de Marketing de Imposter",
          });
          logDebug(`✨ Rol @👑 Co-CEO auto-creado en ${guild.name}`);
        } catch (e) {
          logDebug("No se pudo crear rol @👑 Co-CEO:", e.message);
        }
      }

      // 3. Asignar rol Co-CEO a Tirlem (dueño del servidor) si no lo tiene
      if (coCeoRole && guild.ownerId) {
        try {
          const owner = await guild.members.fetch(guild.ownerId).catch(() => null);
          if (owner && !owner.roles.cache.has(coCeoRole.id)) {
            await owner.roles.add(coCeoRole);
            logDebug(`👑 Rol @👑 Co-CEO asignado al fundador (Tirlem) en ${guild.name}`);
          }
        } catch (e) {
          /* ignore */
        }
      }

      // 4. Canal #estrategia-marketing
      let mktChannel = guild.channels.cache.find(
        (c) =>
          c.isTextBased() &&
          (c.name === "estrategia-marketing" ||
            c.name === "estrategias-marketing" ||
            c.name.includes("marketing")),
      );
      if (!mktChannel && guild.members.me?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
        try {
          mktChannel = await guild.channels.create({
            name: "estrategia-marketing",
            type: ChannelType.GuildText,
            topic:
              "Laboratorio de Marketing, Contenido Viral y Crecimiento de Imposter (imposterparty.com) 🚀",
          });
          logDebug(`✨ Canal #estrategia-marketing auto-creado en ${guild.name}`);

          const welcomeEmbed = new EmbedBuilder()
            .setTitle("🚀 Laboratorio de Marketing & Crecimiento — Imposter")
            .setDescription(
              "¡Bienvenidos al centro de mando de Marketing y Expansión de **Imposter**! 🎉\n\nAquí coordinamos con Tirlem y la Co-CEO la estrategia de contenido para TikTok/Reels, ganchos virales para fiestas y la captación de Miembros Fundadores para financiar **imposterparty.com**.",
            )
            .setColor(0xf59e0b)
            .addFields([
              {
                name: "👑 Asignar rol a la Co-CEO",
                value:
                  "Tirlem puede escribir `!co-ceo @usuario` aquí y Atlas asigna el rol ejecutivo al instante.",
                inline: false,
              },
              {
                name: "🎯 ¿Cómo trabajar con Atlas aquí?",
                value:
                  "Escribe directo, sin etiquetarme. Pide ideas de videos, guiones de 30 segundos, ganchos de comedia o copys para WhatsApp y te los entrego listos para usar.",
                inline: false,
              },
            ])
            .setTimestamp();

          await mktChannel.send({ embeds: [welcomeEmbed] });
        } catch (e) {
          logDebug("No se pudo crear canal #estrategia-marketing:", e.message);
        }
      }
    }
  } catch (err) {
    logDebug("⚠️ Error al inicializar canales y roles al inicio:", err.message);
  }
});

function splitIntoDiscordChunks(text, maxLength = 1900) {
  if (!text || text.length <= maxLength) return [text || ""];

  const chunks = [];
  let remaining = text;

  while (remaining.length > 0) {
    if (remaining.length <= maxLength) {
      chunks.push(remaining);
      break;
    }

    // Buscar el mejor punto de corte natural (párrafos dobles, saltos de línea o espacios)
    let splitIdx = remaining.lastIndexOf("\n\n", maxLength);
    if (splitIdx === -1 || splitIdx < maxLength * 0.4) {
      splitIdx = remaining.lastIndexOf("\n", maxLength);
    }
    if (splitIdx === -1 || splitIdx < maxLength * 0.4) {
      splitIdx = remaining.lastIndexOf(" ", maxLength);
    }
    if (splitIdx === -1) {
      splitIdx = maxLength;
    }

    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }

  return chunks.filter(Boolean);
}

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  try {
    lastMessageReceived = {
      author: message.author.tag || message.author.username,
      channel: message.channel.name || (message.guild ? "texto" : "DM"),
      content: (message.content || "").slice(0, 100),
      time: new Date().toISOString(),
    };

    // 👑 Comando rápido para nombrar Co-CEO: !co-ceo @mención o !asignar-co-ceo @mención
    if (message.content.startsWith("!co-ceo") || message.content.startsWith("!asignar-co-ceo")) {
      const targetMember = message.mentions.members?.first();
      if (!targetMember) {
        await message.reply("⚠️ Menciona a quien va a ser Co-CEO (ejemplo: `!co-ceo @usuario`).");
        return;
      }
      const guild = message.guild;
      if (!guild) return;

      let coCeoRole = guild.roles.cache.find(
        (r) =>
          r.name === "👑 Co-CEO" || r.name === "Co-CEO" || r.name.toLowerCase().includes("co-ceo"),
      );
      if (!coCeoRole && guild.members.me?.permissions?.has(PermissionFlagsBits.ManageRoles)) {
        try {
          coCeoRole = await guild.roles.create({
            name: "👑 Co-CEO",
            color: 0xf59e0b,
            hoist: true,
            mentionable: true,
          });
        } catch (e) {
          /* ignore */
        }
      }

      if (coCeoRole) {
        try {
          await targetMember.roles.add(coCeoRole);
          const embed = new EmbedBuilder()
            .setTitle("👑 ¡Nombramiento Oficial: Co-CEO de Imposter!")
            .setDescription(
              `¡Atención todos! <@${targetMember.id}> entra formalmente al equipo ejecutivo de **Imposter** como **👑 Co-CEO y Directora de Marketing**. 🎉\n\nDesde ya tiene a Atlas a la orden 24/7 en este canal: guiones para TikTok, estrategias virales para fiestas y la venta de pases fundador para financiar **imposterparty.com**. ¡Bienvenida al mando!`,
            )
            .setColor(0xf59e0b)
            .setTimestamp();
          await message.channel.send({ embeds: [embed] });
        } catch (err) {
          await message.reply(
            `⚠️ No pude asignar el rol automáticamente (${err.message}). Por favor verifica que el rol del bot esté por encima de los demás roles en la configuración del servidor.`,
          );
        }
        return;
      }
    }

    const isDM = !message.guild;
    const isMentioned = client.user && message.mentions.has(client.user.id);
    const channelName = (message.channel.name || "").toLowerCase();

    // Canales especiales
    const isSoporteChannel = channelName === "soporte-o-dudas";
    const isFundadorChannel = channelName === "fundador-vip";
    const isMarketingChannel =
      channelName === "estrategia-marketing" ||
      channelName === "estrategias-marketing" ||
      channelName.includes("marketing");
    const isCEOChannel =
      channelName.includes("ceo") ||
      channelName.includes("despacho") ||
      channelName.includes("oficina") ||
      channelName.includes("estrategia") ||
      channelName.includes("junta") ||
      channelName.includes("negocio") ||
      channelName.includes("privado") ||
      channelName.includes("tirlem");

    // El bot responde si:
    // 1. Es mensaje directo (DM)
    // 2. Es mencionado en cualquier canal
    // 3. Es el canal privado del CEO o el canal de Marketing (responde sin necesidad de etiquetar)
    // 4. Es el canal #soporte-o-dudas y el mensaje tiene más de 4 caracteres
    const shouldRespond =
      isDM ||
      isMentioned ||
      isCEOChannel ||
      isMarketingChannel ||
      (isSoporteChannel && message.content.length > 4);

    if (!shouldRespond) return;

    let cleanContent = message.content || "";
    if (client.user) {
      cleanContent = cleanContent.replace(new RegExp(`<@!?${client.user.id}>`, "g"), "").trim();
    }

    if (!cleanContent) {
      const greeting = isCEOChannel
        ? "¿Qué más, Tirlem? Aquí estoy, afinado y pendiente. ¿Qué le metemos hoy al proyecto?"
        : "¡Qué más! Soy Atlas, el copiloto de **Imposter**. ¿Qué necesitas? Pregunta con confianza y vamos al grano.";
      await message.reply(greeting);
      return;
    }

    // 🟢 RESPUESTA INSTANTÁNEA A CHEQUEOS DE VITALIDAD / PING / STATUS (Cero latencia, no depende de la IA externa)
    const normalized = cleanContent
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[¿?¡!]/g, "")
      .trim();

    const isVitalityCheck =
      cleanContent.startsWith("!ping") ||
      cleanContent.startsWith("!status") ||
      cleanContent.startsWith("!activo") ||
      normalized === "atlas estas activo" ||
      normalized === "estas activo" ||
      normalized === "atlas estas en linea" ||
      normalized === "estas en linea" ||
      normalized === "atlas estas despierto" ||
      normalized === "estas despierto" ||
      normalized === "atlas estas ahi" ||
      normalized === "estas ahi" ||
      normalized === "atlas sigues ahi" ||
      normalized === "sigues ahi" ||
      normalized === "hola atlas";

    if (isVitalityCheck) {
      const upMinutes = Math.floor(process.uptime() / 60);
      const pingEmbed = new EmbedBuilder()
        .setTitle("🟢 Atlas activo, afinado y en línea")
        .setDescription(
          `Aquí estoy, pendiente de todo como siempre. Todo fino:\n\n` +
            `• 👑 **Despacho CEO:** escuchando 24/7 (sin necesidad de @mención)\n` +
            `• 🎯 **Marketing:** #estrategia-marketing activo para la Co-CEO y para ti\n` +
            `• 💰 **Pagos:** canal de monetización al día, notificaciones al instante\n` +
            `• 🛰️ **Radar:** registrando telemetría en vivo\n` +
            `• 🧠 **Motor IA:** ${cachedWorkingGeminiModel || GEMINI_MODEL} (Gemini)\n` +
            `• ⏱️ **Uptime:** ${upMinutes} minutos\n\n` +
            `¿Qué le metemos hoy? Dime y arrancamos.`,
        )
        .setColor(0x10b981)
        .setTimestamp();

      await message.reply({ embeds: [pingEmbed] });
      return;
    }

    try {
      await message.channel.sendTyping();
    } catch {
      /* ignore */
    }

    const memKey = getMemoryKey(message);
    const history = conversationMemory.get(memKey) || [];

    const userTag = message.author.tag || message.author.username;

    // Si estamos en el despacho del CEO o en marketing, inyectamos contexto ejecutivo exclusivo y métricas en vivo
    let promptWithContext = `[Mensaje de ${userTag}]: ${cleanContent}`;
    if (isMarketingChannel) {
      promptWithContext = `[SALA DE JUNTAS — MARKETING Y CRECIMIENTO DE IMPOSTER]:
Estás en reunión con Tirlem (CEO) y Lisve (Co-CEO y Directora de Marketing). El mensaje viene de: ${userTag}.
Tu rol: copiloto de marketing — ganchos de 3 segundos para TikTok/Reels, retos de fiesta, copys para WhatsApp/Instagram y la meta de los primeros 100 Fundadores para financiar imposterparty.com.
Tono: pana venezolano directo. Sus ideas se apoyan con el plan completo, jamás se frenan. Respuestas completas, sin humo.

[DATOS REALES DEL RADAR]:
- Partidas iniciadas: ${botLiveMetrics.roundsStarted}
- Vistas a Checkout/Pases: ${botLiveMetrics.paywallViews}
- PWA Instaladas: ${botLiveMetrics.pwaInstalls}
- Dispositivos: Android: ${botLiveMetrics.deviceCounts.android}, iOS: ${botLiveMetrics.deviceCounts.ios}, PC: ${botLiveMetrics.deviceCounts.desktop}

[Mensaje de ${userTag}]: ${cleanContent}`;
    } else if (isCEOChannel) {
      promptWithContext = `[DESPACHO — CONVERSACIÓN CON TIRLEM (CEO)]:
Estás con Tirlem, fundador y CEO de Imposter. Tono de pana de confianza con criterio ejecutivo: análisis directo, pros/contras y prioridades, sin sermones.
Eres su copiloto técnico: evalúas con franqueza y te enfocas en la validación real con usuarios. Respuestas completas hasta el punto final.

[DATOS REALES DEL RADAR]:
- Partidas iniciadas: ${botLiveMetrics.roundsStarted}
- Partidas completadas: ${botLiveMetrics.roundsCompleted}
- PWA Instaladas: ${botLiveMetrics.pwaInstalls}
- Vistas a Checkout/Pases: ${botLiveMetrics.paywallViews}
- Dispositivos: Android: ${botLiveMetrics.deviceCounts.android}, iOS: ${botLiveMetrics.deviceCounts.ios}, PC/Web: ${botLiveMetrics.deviceCounts.desktop}
- Categorías jugadas: ${JSON.stringify(botLiveMetrics.categoryCounts)}
- Último evento: ${botLiveMetrics.lastEventTime || "Aún sin eventos hoy"}

[Mensaje de Tirlem]: ${cleanContent}`;
    } else if (isFundadorChannel) {
      promptWithContext = `[CANAL EXCLUSIVO FUNDADORES VIP]: ${userTag} es un Miembro Fundador Vitalicio ($9.80 USD). Tono cercano y agradecido: son los primeros en confiar en el proyecto.\n\n[Mensaje]: ${cleanContent}`;
    }

    logDebug(`📩 Mensaje recibido en #${channelName || "DM"} de ${userTag}: "${cleanContent}"`);

    const aiReply = await askAI(promptWithContext, history);
    logDebug(`📤 Enviando respuesta a Discord (${aiReply.length} chars)`);

    // Actualizar memoria
    history.push({ role: "user", parts: [{ text: cleanContent }] });
    history.push({ role: "model", parts: [{ text: aiReply }] });
    if (history.length > 8) history.splice(0, history.length - 8);
    conversationMemory.set(memKey, history);

    // Envío segmentado limpio y secuencial para evitar límites o cortes
    const chunks = splitIntoDiscordChunks(aiReply, 1900);
    for (let i = 0; i < chunks.length; i++) {
      if (i === 0) {
        await message.reply(chunks[i]);
      } else {
        await message.channel.send(chunks[i]);
      }
      if (i < chunks.length - 1) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
    logDebug(`✅ Respuesta enviada a Discord exitosamente (${chunks.length} partes).`);
  } catch (err) {
    lastDiscordError = {
      message: err.message,
      stack: err.stack?.slice(0, 300),
      time: new Date().toISOString(),
    };
    logDebug("❌ Error procesando mensaje de Discord:", err.message);
    try {
      await message.reply(
        "⚠️ Se me atravesó un micro-corte conectando con la IA. La conexión con Discord y el despacho siguen finos al 100%. Repíteme el mensaje o lánzame un `!ping`.",
      );
    } catch {
      /* ignore */
    }
  }
});

process.on("unhandledRejection", (err) => {
  console.error("Unhandled Rejection:", err);
});

// Servidor HTTP ligero para Render/Koyeb (Health-Check 24/7 y Receptor de Métricas)
const PORT = process.env.PORT || 3000;
http
  .createServer((req, res) => {
    // Cabeceras CORS para permitir telemetría desde la web y PWA
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === "POST" && (req.url === "/api/telemetry" || req.url === "/api/metrics")) {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 25000) req.destroy();
      });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");

          // 🧹 Reinicio autorizado por el CEO para arrancar métricas limpias
          if (data.action === "reset" || data.type === "reset") {
            botLiveMetrics.roundsStarted = 0;
            botLiveMetrics.roundsCompleted = 0;
            botLiveMetrics.pwaInstalls = 0;
            botLiveMetrics.paywallViews = 0;
            botLiveMetrics.categoryCounts = {};
            botLiveMetrics.deviceCounts = { android: 0, ios: 0, desktop: 0 };
            botLiveMetrics.recentEvents = [];
            botLiveMetrics.lastEventTime = null;
            logDebug("🧹 Métricas de Atlas reiniciadas a cero por orden del CEO.");
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, reset: true, metrics: botLiveMetrics }));
            return;
          }

          const deviceStr = data.device || "Desconocido";
          const nowStr = new Date().toLocaleTimeString();
          botLiveMetrics.lastEventTime = `${nowStr} (${deviceStr})`;

          const isAndroid = /android/i.test(deviceStr);
          const isIos = /iphone|ipad|ios/i.test(deviceStr);
          if (isAndroid) botLiveMetrics.deviceCounts.android++;
          else if (isIos) botLiveMetrics.deviceCounts.ios++;
          else botLiveMetrics.deviceCounts.desktop++;

          if (data.type === "round_start") {
            botLiveMetrics.roundsStarted++;
            const cat = data.category || "Aleatoria";
            botLiveMetrics.categoryCounts[cat] = (botLiveMetrics.categoryCounts[cat] || 0) + 1;

            const fields = [
              { name: "📁 Categoría", value: `**${cat}**`, inline: true },
              { name: "👥 Jugadores", value: `${data.playerCount ?? 4} personas`, inline: true },
              { name: "🕵️‍♂️ Impostores", value: `${data.impostorCount ?? 1}`, inline: true },
              { name: "📱 Dispositivo", value: `**${deviceStr}**`, inline: true },
            ];
            if (data.isAdult) {
              fields.push({ name: "🔞 Modo Picante", value: "Activado (+18)", inline: true });
            }
            if (data.isJester) {
              fields.push({ name: "🃏 El Bufón", value: "En juego", inline: true });
            }

            await sendMetricsToDiscordChannel(
              "🎮 ¡Nueva Partida Iniciada!",
              `Se acaba de iniciar una partida presencial en **${deviceStr}**.`,
              0x3b82f6,
              fields,
            );
          } else if (data.type === "round_finish") {
            botLiveMetrics.roundsCompleted++;
            const winnerName =
              data.winner === "innocents"
                ? "Inocentes 😇"
                : data.winner === "jester"
                  ? "El Bufón 🃏"
                  : "Impostores 🕵️‍♂️";

            await sendMetricsToDiscordChannel(
              "🏆 Partida Concluida con Éxito",
              `Partida terminada. Ganador: **${winnerName}**.`,
              0x10b981,
              [
                { name: "👑 Ganador", value: winnerName, inline: true },
                { name: "📁 Categoría", value: data.category || "Aleatoria", inline: true },
                { name: "📱 Dispositivo", value: deviceStr, inline: true },
              ],
            );
          } else if (data.type === "pwa_install") {
            botLiveMetrics.pwaInstalls++;
            await sendMetricsToDiscordChannel(
              "📱 ¡PWA Instalada en Pantalla de Inicio!",
              `Un jugador añadió **Imposter** como app nativa a su teléfono.`,
              0x8b5cf6,
              [
                { name: "📱 Dispositivo", value: `**${deviceStr}**`, inline: true },
                { name: "⭐ Estado", value: "Acceso Rápido Nativo", inline: true },
              ],
            );
          } else if (data.type === "paywall_view") {
            botLiveMetrics.paywallViews++;
          } else if (data.type === "commerce_embed" && data.title) {
            // v1.3.0: los embeds de monetización (pagos, fundadores, cupones,
            // cambios de datos de cobro) van al canal de PAGOS; el resto a métricas.
            const category = data.category === "pagos" ? "pagos" : "metricas";
            await sendToCategoryChannel(
              category,
              data.title,
              data.description || "",
              typeof data.color === "number" ? data.color : 0xf59e0b,
              Array.isArray(data.fields) ? data.fields : [],
            );
          }

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, metrics: botLiveMetrics }));
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
        }
      });
      return;
    }

    // Default GET status (Diagnóstico completo para monitoreo en vivo)
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify(
        {
          status: "online",
          bot: "Atlas",
          version: "1.3.0",
          uptimeSeconds: Math.round(process.uptime()),
          timestamp: new Date().toISOString(),
          initTime: botInitTime,
          discord: {
            ready: client.isReady(),
            user: client.user ? client.user.tag : null,
            userId: client.user ? client.user.id : null,
            guildCount: client.guilds.cache.size,
            guilds: client.guilds.cache.map((g) => ({
              id: g.id,
              name: g.name,
              memberCount: g.memberCount,
              canManageChannels: !!g.members.me?.permissions?.has(
                PermissionFlagsBits.ManageChannels,
              ),
              canManageRoles: !!g.members.me?.permissions?.has(PermissionFlagsBits.ManageRoles),
            })),
            lastMessageReceived,
            lastDiscordError,
          },
          ai: {
            geminiActive: !!GEMINI_API_KEY,
            groqActive: !!GROQ_API_KEY,
            openRouterActive: !!OPENROUTER_API_KEY,
            activeModel: cachedWorkingGeminiModel || GEMINI_MODEL,
          },
          metrics: botLiveMetrics,
        },
        null,
        2,
      ),
    );
  })
  .listen(PORT, () => {
    console.log(`🌐 Servidor de monitoreo HTTP activo en el puerto ${PORT}`);

    // 💓 Keep-Alive Automático: Previene que Render duerma el bot por inactividad
    const RENDER_EXTERNAL_URL =
      process.env.RENDER_EXTERNAL_URL || "https://atlas-bot-2xh4.onrender.com";
    if (RENDER_EXTERNAL_URL) {
      logDebug(`💓 Keep-alive activado hacia: ${RENDER_EXTERNAL_URL} (cada 10 min)`);
      setInterval(
        () => {
          fetch(RENDER_EXTERNAL_URL)
            .then(() => logDebug("💓 Keep-alive ping enviado a Render exitosamente"))
            .catch(() => {});
        },
        10 * 60 * 1000,
      ); // Ping cada 10 minutos (Render duerme a los 15 min)
    }
  });

client.login(DISCORD_BOT_TOKEN).catch((err) => {
  lastDiscordError = {
    message: err.message,
    type: "LOGIN_ERROR",
    time: new Date().toISOString(),
  };
  console.error("❌ Error al iniciar sesión en Discord:", err.message);
});
