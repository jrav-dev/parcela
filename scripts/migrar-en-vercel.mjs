// Aplica las migraciones pendientes antes de compilar, solo en el despliegue de producción.
// Una vista previa no debe cambiar la base de datos real.
import { execFileSync } from "node:child_process";

if (process.env.VERCEL_ENV === "production") {
  // Las migraciones necesitan la conexión directa, sin el agrupador de Neon.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en Vercel");
  execFileSync("node", ["node_modules/drizzle-kit/bin.cjs", "migrate"], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url } });
} else {
  console.log("Sin migraciones: no es producción.");
}
