import { and, asc, eq, gte, inArray, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { BaseDatos } from "@/db";
import { apartados, categorias, cuentas, frecuencia, movimientos, repeticiones, repetidos } from "@/db/schema";
import { diaEnMes, siguiente, tocaEn, vencidas } from "./calendario";
import { esFecha, hoy as hoyEnEspana, sumarMeses } from "./fechas";
import { camposComunes, comprobarRelaciones, leerImporte, type Errores } from "./movimientos";

export const MAX_REPETIDOS = 60;

const esquema = z.object({
  ...camposComunes,
  proxima: z.string().refine(esFecha, "Elige una fecha"),
  frecuencia: z.enum(frecuencia.enumValues, "Elige cada cuánto"),
  cuentaMesSiguiente: z.boolean(),
  automatico: z.boolean(),
});
export type DatosRepetido = z.input<typeof esquema>;
export type ErroresRepetido = Errores & Partial<Record<"proxima" | "frecuencia", string>>;
export type ResultadoRepetido = { ok: true; id: number } | { ok: false; errores: ErroresRepetido };

const fallo = (errores: ErroresRepetido): ResultadoRepetido => ({ ok: false, errores });
const NO_EXISTE = fallo({ general: "Ya no existe. Recarga la página." });

type Fila = typeof repetidos.$inferSelect;

// ─── Leer ────────────────────────────────────────────────────────────────────

async function conHechos(db: BaseDatos, userId: string) {
  const lista = await db.select().from(repetidos).where(eq(repetidos.userId, userId)).orderBy(asc(repetidos.id));
  const marcas = lista.length ? await db.select().from(repeticiones).where(eq(repeticiones.userId, userId)) : [];
  const hechos = new Map(lista.map((r) => [r.id, new Set<string>()]));
  for (const m of marcas) hechos.get(m.repetidoId)?.add(m.mes);
  return { lista, hechos };
}

/** Todos los repetidos con sus nombres, lo que tienen pendiente y cuándo vuelven a tocar. */
export async function getRepetidos(db: BaseDatos, userId: string, hoy = hoyEnEspana()) {
  const destino = alias(cuentas, "destino");
  const { hechos } = await conHechos(db, userId);
  const filas = await db
    .select({ r: repetidos, cuenta: cuentas.nombre, destino: destino.nombre, categoria: categorias.nombre, icono: categorias.icono, apartado: apartados.nombre })
    .from(repetidos)
    .innerJoin(cuentas, and(eq(cuentas.id, repetidos.cuentaId), eq(cuentas.userId, userId)))
    .leftJoin(destino, and(eq(destino.id, repetidos.cuentaDestinoId), eq(destino.userId, userId)))
    .leftJoin(categorias, and(eq(categorias.id, repetidos.categoriaId), eq(categorias.userId, userId)))
    .leftJoin(apartados, and(eq(apartados.id, repetidos.apartadoId), eq(apartados.userId, userId)))
    .where(eq(repetidos.userId, userId))
    .orderBy(asc(repetidos.dia), asc(repetidos.id));
  return filas.map(({ r, ...nombres }) => {
    const suyos = hechos.get(r.id) ?? new Set<string>();
    return {
      ...r,
      ...nombres,
      titulo: r.descripcion ?? (r.tipo === "traspaso" ? "Traspaso" : r.tipo === "gasto_ajeno" ? "Gasto ajeno" : nombres.categoria ?? "Sin categoría"),
      pendientes: r.pausado ? [] : vencidas(r, suyos, hoy),
      siguiente: r.pausado ? null : siguiente(r, suyos, hoy),
    };
  });
}
export type Repetido = Awaited<ReturnType<typeof getRepetidos>>[number];

// ─── Crear y cambiar ─────────────────────────────────────────────────────────

export async function guardarRepetido(db: BaseDatos, userId: string, id: number | null, entrada: unknown, hoy = hoyEnEspana()): Promise<ResultadoRepetido> {
  const r = esquema.safeParse(entrada);
  if (!r.success) {
    const errores: ErroresRepetido = {};
    for (const { path, message } of r.error.issues) errores[(path[0] as keyof ErroresRepetido) ?? "general"] ??= message;
    return fallo(errores);
  }
  const d = r.data;
  const v = await comprobarRelaciones(db, userId, d);
  if ("errores" in v) return fallo(v.errores!);

  // Se puede empezar un poco atrás para ponerse al día, pero no llenar de golpe meses de movimientos.
  const malaFecha =
    d.proxima < `${sumarMeses(hoy.slice(0, 7), -1)}-01`
      ? "Como muy pronto, el mes pasado"
      : d.proxima.slice(0, 7) > sumarMeses(hoy.slice(0, 7), 24)
        ? "Elige una fecha de los próximos dos años"
        : null;

  const valores = {
    ...v.valores,
    frecuencia: d.frecuencia,
    dia: Number(d.proxima.slice(8)),
    desde: d.proxima.slice(0, 7),
    cuentaMesSiguiente: d.cuentaMesSiguiente,
    automatico: d.automatico,
  };
  if (id === null) {
    if (malaFecha) return fallo({ proxima: malaFecha });
    if ((await db.$count(repetidos, eq(repetidos.userId, userId))) >= MAX_REPETIDOS) return fallo({ general: "Has llegado al máximo de repetidos" });
    const [nuevo] = await db.insert(repetidos).values({ ...valores, userId }).returning({ id: repetidos.id });
    return { ok: true, id: nuevo.id };
  }
  return db.transaction(async (tx) => {
    const [actual] = await tx.select().from(repetidos).where(and(eq(repetidos.userId, userId), eq(repetidos.id, id))).for("update");
    if (!actual) return NO_EXISTE;
    // Si la fecha es una de las que ya tenía, se conserva su ritmo: el día 31 no pasa a ser 30
    // por editarlo en un mes corto, ni se pierde lo que estuviera pendiente de antes.
    const suya = tocaEn(actual, valores.desde) && diaEnMes(valores.desde, actual.dia) === d.proxima;
    if (suya && actual.frecuencia === d.frecuencia) Object.assign(valores, { dia: actual.dia, desde: actual.desde });
    else if (malaFecha) return fallo({ proxima: malaFecha });
    await tx.update(repetidos).set(valores).where(and(eq(repetidos.userId, userId), eq(repetidos.id, id)));
    return { ok: true, id };
  });
}

/** Al reanudar se sigue desde la próxima fecha: lo que pasó mientras estaba en pausa no se apunta. */
export async function pausarRepetido(db: BaseDatos, userId: string, id: number, pausar: boolean, hoy = hoyEnEspana()): Promise<ResultadoRepetido> {
  const suyo = and(eq(repetidos.userId, userId), eq(repetidos.id, id));
  const [r] = await db.select().from(repetidos).where(suyo);
  if (!r) return NO_EXISTE;
  if (!pausar) {
    const usadas = [r.cuentaId, ...(r.cuentaDestinoId ? [r.cuentaDestinoId] : [])];
    const activas = await db.$count(cuentas, and(eq(cuentas.userId, userId), eq(cuentas.activa, true), inArray(cuentas.id, usadas)));
    if (activas < usadas.length) return fallo({ general: "Usa una cuenta archivada. Recupérala o cambia la cuenta antes." });
  }
  const desde = pausar ? r.desde : (siguiente(r, new Set(), hoy)?.slice(0, 7) ?? r.desde);
  await db.update(repetidos).set({ pausado: pausar, desde }).where(suyo);
  return { ok: true, id };
}

/** Lo ya apuntado se queda; solo deja de repetirse. */
export async function borrarRepetido(db: BaseDatos, userId: string, id: number): Promise<ResultadoRepetido> {
  const [r] = await db.delete(repetidos).where(and(eq(repetidos.userId, userId), eq(repetidos.id, id))).returning({ id: repetidos.id });
  return r ? { ok: true, id } : NO_EXISTE;
}

// ─── Apuntar ─────────────────────────────────────────────────────────────────

/** Marca el mes y crea el movimiento. Si otro proceso ya lo resolvió, no hace nada. */
async function apuntar(tx: BaseDatos, r: Fila, fecha: string, importeCent = r.importeCent) {
  const mes = fecha.slice(0, 7);
  const marcado = await tx
    .insert(repeticiones)
    .values({ userId: r.userId, repetidoId: r.id, mes })
    .onConflictDoNothing()
    .returning({ mes: repeticiones.mes });
  if (!marcado.length) return false;
  await tx.insert(movimientos).values({
    userId: r.userId,
    fecha,
    periodo: r.cuentaMesSiguiente ? sumarMeses(mes, 1) : mes,
    tipo: r.tipo,
    cuentaId: r.cuentaId,
    cuentaDestinoId: r.cuentaDestinoId,
    categoriaId: r.categoriaId,
    apartadoId: r.apartadoId,
    importeCent,
    descripcion: r.descripcion,
  });
  return true;
}

/** Apunta los automáticos que ya han llegado. Se puede llamar las veces que sea. Devuelve cuántos. */
export async function ponerAlDia(db: BaseDatos, userId: string, hoy = hoyEnEspana()) {
  const { lista, hechos } = await conHechos(db, userId);
  const toca = lista
    .filter((r) => r.automatico && !r.pausado)
    .flatMap((r) => vencidas(r, hechos.get(r.id)!, hoy).map((fecha) => ({ r, fecha })));
  if (!toca.length) return 0;
  return db.transaction(async (tx) => {
    let n = 0;
    for (const { r, fecha } of toca) if (await apuntar(tx, r, fecha)) n++;
    return n;
  });
}

/** Para la tarea diaria: todos los usuarios que tienen algún automático en marcha. */
export async function ponerAlDiaATodos(db: BaseDatos, hoy = hoyEnEspana()) {
  const usuarios = await db
    .selectDistinct({ userId: repetidos.userId })
    .from(repetidos)
    .where(and(eq(repetidos.automatico, true), eq(repetidos.pausado, false)));
  let n = 0;
  for (const { userId } of usuarios) {
    // Un problema con un usuario no deja a los demás sin apuntar.
    try {
      n += await ponerAlDia(db, userId, hoy);
    } catch (e) {
      console.error("No se han podido apuntar los repetidos de un usuario", e);
    }
  }
  return n;
}

async function buscarMes(tx: BaseDatos, userId: string, id: number, mes: string, hoy: string) {
  const [r] = await tx.select().from(repetidos).where(and(eq(repetidos.userId, userId), eq(repetidos.id, id))).for("update");
  // Se puede resolver por adelantado, pero solo dentro del mes en curso.
  return r && !r.pausado && /^\d{4}-\d{2}$/.test(mes) && mes <= hoy.slice(0, 7) && tocaEn(r, mes) ? r : undefined;
}
const RESUELTO = fallo({ general: "Ese mes ya estaba resuelto" });

/** Confirma un mes. Si el importe ha cambiado, el nuevo será el que se proponga la próxima vez. */
export async function confirmarMes(db: BaseDatos, userId: string, id: number, mes: string, importe: string, hoy = hoyEnEspana()): Promise<ResultadoRepetido> {
  const importeCent = leerImporte(String(importe));
  if (typeof importeCent === "string") return fallo({ importe: importeCent });
  return db.transaction(async (tx) => {
    const r = await buscarMes(tx, userId, id, String(mes), hoy);
    if (!r) return NO_EXISTE;
    const fecha = diaEnMes(mes, r.dia);
    if (!(await apuntar(tx, r, fecha > hoy ? hoy : fecha, importeCent))) return RESUELTO;
    await tx.update(repetidos).set({ importeCent }).where(and(eq(repetidos.userId, userId), eq(repetidos.id, id)));
    return { ok: true, id };
  });
}

export async function omitirMes(db: BaseDatos, userId: string, id: number, mes: string, hoy = hoyEnEspana()): Promise<ResultadoRepetido> {
  return db.transaction(async (tx) => {
    if (!(await buscarMes(tx, userId, id, String(mes), hoy))) return NO_EXISTE;
    const [m] = await tx.insert(repeticiones).values({ userId, repetidoId: id, mes, omitida: true }).onConflictDoNothing().returning({ mes: repeticiones.mes });
    return m ? { ok: true, id } : RESUELTO;
  });
}

// ─── Detectar ────────────────────────────────────────────────────────────────

const MESES_MIRADOS = 3;
/** Quita de la lista el elemento cuyo importe más se parece y lo devuelve. */
function sacarParecido<T>(lista: T[], cent: number, importe: (x: T) => number) {
  if (!lista.length) return undefined;
  const distancia = (x: T) => Math.abs(importe(x) - cent);
  const mejor = lista.reduce((a, b) => (distancia(b) < distancia(a) ? b : a));
  return lista.splice(lista.indexOf(mejor), 1)[0];
}
const mediana = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)];

/**
 * Busca lo que se repite solo: mismo tipo, cuenta, categoría y apartado en cada uno de los tres últimos
 * meses completos, una vez al mes o dos (como dos recibos de la luz).
 */
export async function getSugerencias(db: BaseDatos, userId: string, hoy = hoyEnEspana()) {
  const actual = hoy.slice(0, 7);
  const meses = Array.from({ length: MESES_MIRADOS }, (_, i) => sumarMeses(actual, i - MESES_MIRADOS));
  const destino = alias(cuentas, "destino");
  const filas = await db
    .select({ m: movimientos, cuenta: cuentas.nombre, activa: cuentas.activa, destino: destino.nombre, categoria: categorias.nombre, icono: categorias.icono, apartado: apartados.nombre })
    .from(movimientos)
    .innerJoin(cuentas, and(eq(cuentas.id, movimientos.cuentaId), eq(cuentas.userId, userId)))
    .leftJoin(destino, and(eq(destino.id, movimientos.cuentaDestinoId), eq(destino.userId, userId)))
    .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
    .leftJoin(apartados, and(eq(apartados.id, movimientos.apartadoId), eq(apartados.userId, userId)))
    .where(and(eq(movimientos.userId, userId), gte(movimientos.periodo, meses[0]), isNull(movimientos.redondeoDeId), inArray(movimientos.tipo, ["ingreso", "gasto_fijo", "traspaso"])))
    .orderBy(asc(movimientos.fecha), asc(movimientos.id));
  const existentes = await db.select().from(repetidos).where(eq(repetidos.userId, userId));

  type Clave = Pick<Fila, "tipo" | "cuentaId" | "cuentaDestinoId" | "categoriaId" | "apartadoId">;
  const claveDe = (x: Clave) => [x.tipo, x.cuentaId, x.cuentaDestinoId ?? 0, x.categoriaId ?? 0, x.apartadoId ?? 0].join("-");
  const sugerencias = [];
  for (const [clave, grupo] of Map.groupBy(filas, (f) => claveDe(f.m))) {
    if (!grupo[0].activa || (grupo[0].m.tipo !== "traspaso" && !grupo[0].m.categoriaId)) continue;
    const porMes = Map.groupBy(grupo, (f) => f.m.periodo);
    const veces = porMes.get(meses[0])?.length ?? 0;
    if (veces < 1 || veces > 2 || meses.some((p) => porMes.get(p)?.length !== veces)) continue;
    // Con dos al mes, se emparejan de mayor a menor importe.
    const porImporte = meses.map((p) => porMes.get(p)!.toSorted((a, b) => b.m.importeCent - a.m.importeCent));
    let series = Array.from({ length: veces }, (_, i) => porImporte.map((mes) => mes[i]));
    const ultimos = new Map(series.map((serie) => [serie, serie.at(-1)!]));
    // Lo ya apuntado en el mes en curso, o en el siguiente si es la nómina, no se vuelve a proponer.
    for (const p of [actual, sumarMeses(actual, 1)]) {
      const libres = [...series];
      for (const f of porMes.get(p) ?? []) {
        const serie = sacarParecido(libres, f.m.importeCent, (x) => x.at(-1)!.m.importeCent);
        if (serie) ultimos.set(serie, f);
      }
    }
    // Tampoco lo que ya se repite.
    const sinRepetir = [...series];
    for (const r of existentes.filter((r) => claveDe(r) === clave)) sacarParecido(sinRepetir, r.importeCent, (x) => x.at(-1)!.m.importeCent);
    const todas = series;
    series = series.filter((x) => sinRepetir.includes(x));
    for (const serie of series) {
      const ultimo = ultimos.get(serie)!;
      const finDeMes = serie.every(({ m }) => m.fecha === diaEnMes(m.fecha.slice(0, 7), 31));
      const dia = finDeMes ? 31 : mediana(serie.map(({ m }) => Number(m.fecha.slice(8))));
      const descripciones = new Set(serie.map(({ m }) => m.descripcion));
      sugerencias.push({
        clave: `${clave}-${todas.indexOf(serie)}`,
        tipo: ultimo.m.tipo,
        cuentaId: ultimo.m.cuentaId,
        cuentaDestinoId: ultimo.m.cuentaDestinoId,
        categoriaId: ultimo.m.categoriaId,
        cuenta: ultimo.cuenta,
        destino: ultimo.destino,
        categoria: ultimo.categoria,
        icono: ultimo.icono,
        apartado: ultimo.apartado,
        apartadoId: ultimo.m.apartadoId,
        importeCent: ultimo.m.importeCent,
        // Se propone la última descripción si es siempre la misma o no lleva cifras: «Neto 29,71 €» no vale para el mes que viene.
        descripcion: descripciones.size === 1 || !/\d/.test(ultimo.m.descripcion ?? "") ? ultimo.m.descripcion : null,
        // Un ingreso no siempre llega el mismo día: mejor confirmarlo que darlo por cobrado.
        automatico: ultimo.m.tipo !== "ingreso" && new Set(serie.map(({ m }) => m.importeCent)).size === 1,
        cuentaMesSiguiente: ultimo.m.periodo > ultimo.m.fecha.slice(0, 7),
        dia,
        proxima: diaEnMes(sumarMeses(ultimo.m.fecha.slice(0, 7), 1), dia),
      });
    }
  }
  return sugerencias.sort((a, b) => a.proxima.localeCompare(b.proxima));
}
export type Sugerencia = Awaited<ReturnType<typeof getSugerencias>>[number];

/** Crea los elegidos. Se vuelven a calcular aquí: del navegador solo llegan sus claves. */
export async function aceptarSugerencias(db: BaseDatos, userId: string, claves: unknown, hoy = hoyEnEspana()) {
  if (!Array.isArray(claves)) return 0;
  const elegidas = (await getSugerencias(db, userId, hoy)).filter((s) => claves.includes(s.clave));
  const hueco = MAX_REPETIDOS - (await db.$count(repetidos, eq(repetidos.userId, userId)));
  const filas = elegidas.slice(0, Math.max(hueco, 0)).map((s) => ({
    userId,
    tipo: s.tipo,
    cuentaId: s.cuentaId,
    cuentaDestinoId: s.cuentaDestinoId,
    categoriaId: s.categoriaId,
    apartadoId: s.apartadoId,
    importeCent: s.importeCent,
    descripcion: s.descripcion,
    frecuencia: "mensual" as const,
    dia: s.dia,
    desde: s.proxima.slice(0, 7),
    cuentaMesSiguiente: s.cuentaMesSiguiente,
    automatico: s.automatico,
  }));
  if (filas.length) await db.insert(repetidos).values(filas);
  return filas.length;
}
