import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { movimientos } from "@/db/schema";
import { aplicarCambios, MAX_ELEGIDOS, type Cambiable, type ErroresCambios } from "./cambios";
import { getOpciones } from "./consultas";
import { ajustarRedondeo } from "./movimientos";

const id = z.number().int().positive();
const esquemaIds = z.array(id).min(1, "Elige algún movimiento").max(MAX_ELEGIDOS, `Como mucho, ${MAX_ELEGIDOS} a la vez`);
const esquemaCambios = z.object({
  clase: z.enum(["gasto", "ingreso", "traspaso"]).optional(),
  cuentaId: id.optional(),
  cuentaDestinoId: id.optional(),
  categoriaId: id.nullable().optional(),
  apartadoId: id.nullable().optional(),
});

/** `id` es el del primer movimiento. */
export type ResultadoVarios = { ok: true; id: number } | { ok: false; errores: ErroresCambios };
const fallo = (errores: ErroresCambios): ResultadoVarios => ({ ok: false, errores });

const YA_NO = "Alguno de estos movimientos ya no existe. Recarga la página y vuelve a elegirlos.";

/** Cambia varios movimientos a la vez: o todos, o ninguno. Los redondeos no se tocan, siguen a su gasto. */
export async function cambiarVarios(db: BaseDatos, userId: string, entradaIds: unknown, entrada: unknown): Promise<ResultadoVarios> {
  const ids = esquemaIds.safeParse(entradaIds);
  if (!ids.success) return fallo({ general: ids.error.issues[0].message });
  const c = esquemaCambios.safeParse(entrada);
  if (!c.success) return fallo({ general: "Estos cambios no son válidos" });
  if (Object.values(c.data).every((v) => v === undefined)) return fallo({ general: "Elige qué quieres cambiar" });
  const unicos = [...new Set(ids.data)];
  const opciones = await getOpciones(db, userId);

  return db.transaction(async (tx) => {
    const lista = await tx
      .select()
      .from(movimientos)
      .where(and(eq(movimientos.userId, userId), inArray(movimientos.id, unicos)))
      .orderBy(movimientos.id)
      .for("update");
    if (lista.length !== unicos.length) return fallo({ general: YA_NO });
    const suyos = lista.filter((m) => !m.redondeoDeId);
    if (!suyos.length) return fallo({ general: "Los redondeos se cambian desde su gasto" });

    // Se comprueban todos antes de escribir. Los que acaban igual se guardan juntos.
    const grupos = new Map<string, { valores: Cambiable; ids: number[] }>();
    for (const { id: suyo, tipo, cuentaId, cuentaDestinoId, categoriaId, apartadoId } of suyos) {
      const r = aplicarCambios({ tipo, cuentaId, cuentaDestinoId, categoriaId, apartadoId }, c.data, opciones);
      if ("errores" in r) return fallo(r.errores);
      const clave = JSON.stringify(r.valores);
      const grupo = grupos.get(clave) ?? { valores: r.valores, ids: [] };
      grupo.ids.push(suyo);
      grupos.set(clave, grupo);
    }
    for (const g of grupos.values()) {
      await tx.update(movimientos).set(g.valores).where(and(eq(movimientos.userId, userId), inArray(movimientos.id, g.ids)));
    }

    // Un redondeo depende de la cuenta y de que siga siendo un gasto.
    const antes = new Map(suyos.map((m) => [m.id, m]));
    const redondeos = await tx
      .select({ gastoId: movimientos.redondeoDeId })
      .from(movimientos)
      .where(and(eq(movimientos.userId, userId), isNotNull(movimientos.redondeoDeId), inArray(movimientos.redondeoDeId, [...antes.keys()])));
    for (const g of grupos.values()) {
      for (const { gastoId } of redondeos.filter((r) => g.ids.includes(r.gastoId!))) {
        const m = antes.get(gastoId!)!;
        if (m.cuentaId === g.valores.cuentaId && g.valores.tipo.startsWith("gasto")) continue;
        await ajustarRedondeo(tx, { ...m, ...g.valores }, true, m.cuentaId);
      }
    }
    return { ok: true, id: unicos[0] };
  });
}

/** Borra varios movimientos, con sus redondeos. Los que ya no existan se ignoran. */
export async function borrarVarios(db: BaseDatos, userId: string, entradaIds: unknown): Promise<ResultadoVarios> {
  const ids = esquemaIds.safeParse(entradaIds);
  if (!ids.success) return fallo({ general: ids.error.issues[0].message });
  await db.delete(movimientos).where(and(eq(movimientos.userId, userId), inArray(movimientos.id, ids.data)));
  return { ok: true, id: ids.data[0] };
}
