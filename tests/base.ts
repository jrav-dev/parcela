import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { BaseDatos } from "@/db";
import * as schema from "@/db/schema";

/** Postgres en memoria con las migraciones reales. */
export async function crearBase() {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db as unknown as BaseDatos;
}

export async function crearUsuario(db: BaseDatos, id: string, extra: Partial<typeof schema.user.$inferInsert> = {}) {
  await db.insert(schema.user).values({ id, name: id, email: `${id}@ejemplo.test`, ...extra });
  return id;
}
