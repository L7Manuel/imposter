/**
 * Puerta de seguridad P0-2 — Verifica que NINGÚN secreto del servidor
 * (security.server.ts) haya terminado en el bundle público del navegador.
 *
 * Se ejecuta como parte de `npm run build` (y por ende de `npm run deploy`):
 * si encuentra un secreto en .output/public, el build FALLA con código 1.
 *
 * Nota: los "hashes VIP" de security.ts son públicos por diseño (no permiten
 * forjar nada) y NO se escanean. Solo se buscan sales, sellos y semillas.
 */

const fs = require("fs");
const path = require("path");

const SECRETS = [
  // Sales de tokens y verificación
  "imposter-v1-salt-9f8e7d",
  "imposter-verify-v1",
  // Secretos de firma (permiten FORJAR credenciales)
  "imposter-founder-v1-secret",
  "imposter-ceo-master-v2-vault",
  "imposter-ceo-rotated-v2-seal",
  "imposter-approved-purchase-v1-seal",
  // Semilla del cifrado de la bóveda VIP
  "9f4b2c8e1a7d3f6b",
  // Los hashes de verificación CEO de fábrica (permiten reconocer tokens)
  "ee150df582f0b2130dfb7f240a8301a509b51a39b96f622321e48ef152a71bf3",
  "5cd20db932697e488ab667d8a1297f994f23df925a29bd7cb01074e503b9cfe3",
  // Los códigos VIP cifrados
  "726c91c38c30cb60903a",
];

const CLIENT_DIR = path.join(__dirname, "..", ".output", "public");

function* walkFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walkFiles(full);
    } else {
      yield full;
    }
  }
}

let leaked = [];
for (const file of walkFiles(CLIENT_DIR)) {
  const ext = path.extname(file).toLowerCase();
  if (![".js", ".css", ".html", ".json", ".webmanifest", ".txt", ".svg"].includes(ext)) continue;
  let content;
  try {
    content = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const secret of SECRETS) {
    if (content.includes(secret)) {
      leaked.push({ file: path.relative(CLIENT_DIR, file), secret });
    }
  }
}

if (leaked.length > 0) {
  console.error("\n[SEGURIDAD] ¡FUGA DE SECRETOS DETECTADA EN EL BUNDLE CLIENTE!");
  for (const { file, secret } of leaked) {
    console.error(`  - ${file} contiene "${secret.slice(0, 28)}…"`);
  }
  console.error(
    "\nAlgo en el código cliente está importando src/lib/security.server.ts.",
    "Revisa los imports y vuelve a compilar.\n",
  );
  process.exit(1);
}

console.log(
  `[SEGURIDAD] Bundle cliente verificado: 0 secretos de security.server en .output/public (${SECRETS.length} patrones revisados).`,
);
