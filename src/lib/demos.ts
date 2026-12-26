import { and, eq, lt, gte, count } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import { user } from "@/db/schema";

export const HORAS_DEMO = 24;
/** Tope de demos vivas a la vez, para que nadie llene la base de datos. */
export const MAX_DEMOS = 300;

const limite = (ahora: Date) => new Date(ahora.getTime() - HORAS_DEMO * 3_600_000);

export const demoCaducada = (creada: Date, ahora = new Date()) => creada < limite(ahora);

/** Borra las demos caducadas con todo lo suyo (las claves foráneas borran en cascada). */
export async function borrarDemosCaducadas(db: BaseDatos, ahora = new Date()) {
  const filas = await db
    .delete(user)
    .where(and(eq(user.isAnonymous, true), lt(user.createdAt, limite(ahora))))
    .returning({ id: user.id });
  return filas.length;
}

export async function hayHuecoParaDemo(db: BaseDatos, ahora = new Date()) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(user)
    .where(and(eq(user.isAnonymous, true), gte(user.createdAt, limite(ahora))));
  return n < MAX_DEMOS;
}
