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
    title: "Protocolo de Tareas",
    items: [
      "Sala online: cada jugador recibe tareas y el grupo repara el medidor en equipo (3 tareas con Party Pass PRO).",
      "El impostor ve tareas falsas y, con PRO, puede sabotear luces, comunicaciones y puertas.",
      "Nuevo botón de Reunión de Emergencia para saltar al debate y votar.",
      "Ahora te avisamos cuando hay una nueva versión lista para recargar.",
      "Las categorías oficiales llegan con la app: decimos adiós al creador de listas personalizadas.",
    ],
  },
];
