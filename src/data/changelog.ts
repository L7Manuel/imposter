export const APP_VERSION = "2.1.0";

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "2.1.0",
    date: "2026-12-05",
    title: "Experiencia Esencial de Deducción",
    items: [
      "Juego de fiesta de deducción social y misterio (estilo Spyfall), tanto en Pass & Play local como en Salas Online.",
      "Sensor biométrico de huella para escanear y revelar el rol secreto de cada jugador.",
      "Sistema de pases Party Pass (PRO) y generador de cupones para testers y fundadores.",
      "Categorías oficiales curadas para mantener la mejor experiencia de juego en cada partida.",
      "Aviso de actualización automática y mejoras de legibilidad y contraste móvil.",
    ],
  },
];
