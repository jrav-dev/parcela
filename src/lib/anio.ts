import { and, between, eq, inArray } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import { categorias, movimientos } from "@/db/schema";
import { diaDe, diasDelMes, resumirMeses, type DiaDeCuenta } from "./ahorro";
import { suma } from "./consultas";

const mesDe = (anio: number, m: number) => `${anio}-${String(m).padStart(2, "0")}`;
const anioDe = (periodo: string) => Number(periodo.slice(0, 4));

/** Hasta dónde se cuenta un año para compararlo con otro: el mes y, dentro de él, el día. */
export type Corte = { mes: string; dia: number };
const dentro = (d: { periodo: string; fecha: string }, c: Corte) => d.periodo < c.mes || (d.periodo === c.mes && diaDe(d) <= c.dia);

/** Un año y el anterior. El que está en marcha se compara con el mismo día del anterior. */
export function periodoDeAnio(anio: number, hoy: string) {
  const mesActual = hoy.slice(0, 7);
  const actual = anioDe(hoy);
  const estado = anio === actual ? ("en curso" as const) : anio < actual ? ("cerrado" as const) : ("futuro" as const);
  if (estado !== "en curso") return { estado, hastaMes: mesDe(anio, 12), cortePrevio: { mes: mesDe(anio - 1, 12), dia: 31 }, entero: true };
  const dia = Number(hoy.slice(8));
  const m = Number(hoy.slice(5, 7));
  const acabado = dia >= diasDelMes(mesActual);
  return {
    estado,
    hastaMes: mesActual,
    // El último día del mes se compara con el mes entero: febrero puede tener un día más.
    cortePrevio: { mes: mesDe(anio - 1, m), dia: acabado ? 31 : dia },
    entero: acabado && m === 12,
  };
}

/** Los años con algo apuntado, y siempre el actual si hay datos. */
export function aniosCon(periodos: string[], hoy: string) {
  if (!periodos.length) return [];
  const orden = [...periodos, hoy.slice(0, 7)].sort();
  const primero = anioDe(orden[0]);
  return Array.from({ length: anioDe(orden.at(-1)!) - primero + 1 }, (_, i) => primero + i);
}

function totales(dias: DiaDeCuenta[]) {
  const t = { ingresosCent: 0, gastosCent: 0, extraCent: 0 };
  for (const d of dias) {
    t.ingresosCent += d.ingresosCent;
    t.gastosCent -= d.gastosCent;
    t.extraCent += d.extraCent;
  }
  return { ...t, ahorroCent: t.ingresosCent - t.gastosCent };
}

/** `dias` son los de todas las cuentas juntas, e `inicialCent` la suma de sus saldos iniciales. */
export function resumirAnio(dias: DiaDeCuenta[], anio: number, hoy: string, inicialCent: number) {
  const p = periodoDeAnio(anio, hoy);
  const primero = dias[0]?.periodo;
  // Si el año anterior está a medias, comparar totales engañaría.
  const comparable = p.estado !== "futuro" && primero !== undefined && primero <= mesDe(anio - 1, 1);
  const suyos = dias.filter((d) => anioDe(d.periodo) === anio && d.periodo <= p.hastaMes);
  const cambio = (lista: DiaDeCuenta[]) => {
    const t = totales(lista);
    return t.ahorroCent + t.extraCent;
  };
  const empezoCent = inicialCent + cambio(dias.filter((d) => anioDe(d.periodo) < anio));
  const actual = totales(suyos);
  const meses = (a: number) => resumirMeses(dias, Array.from({ length: 12 }, (_, i) => mesDe(a, i + 1)), false);
  const previos = p.estado !== "futuro" && dias.some((d) => anioDe(d.periodo) === anio - 1) ? meses(anio - 1) : null;
  return {
    estado: p.estado,
    actual,
    empezoCent,
    /** Lo que había al acabar o, si está en marcha, sin lo apuntado para los meses que vienen. */
    quedaCent: empezoCent + actual.ahorroCent + actual.extraCent,
    /** Lo ya apuntado para más adelante, como una nómina que llega antes. */
    adelantadoCent: p.estado === "en curso" ? cambio(dias.filter((d) => d.periodo > p.hastaMes)) : 0,
    previo: comparable
      ? { anio: anio - 1, hasta: p.entero ? null : p.cortePrevio, ...totales(dias.filter((d) => anioDe(d.periodo) === anio - 1 && dentro(d, p.cortePrevio))) }
      : null,
    meses: meses(anio).map((m, i) => ({
      periodo: m.periodo,
      actualCent: m.periodo > p.hastaMes || m.periodo < primero! ? null : m.quedaCent,
      previoCent: previos && previos[i].periodo >= primero! ? previos[i].quedaCent : null,
    })),
  };
}

export type ResumenAnio = ReturnType<typeof resumirAnio>;

/** Gasto de un año por categoría, junto al del anterior hasta la misma fecha. */
export async function getCategoriasDeAnio(db: BaseDatos, userId: string, anio: number, hoy: string) {
  const p = periodoDeAnio(anio, hoy);
  const filas = await db
    .select({
      periodo: movimientos.periodo,
      fecha: movimientos.fecha,
      tipo: movimientos.tipo,
      id: categorias.id,
      nombre: categorias.nombre,
      icono: categorias.icono,
      total: suma(movimientos.importeCent),
    })
    .from(movimientos)
    .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
    .where(
      and(
        eq(movimientos.userId, userId),
        between(movimientos.periodo, mesDe(anio - 1, 1), p.hastaMes),
        inArray(movimientos.tipo, ["gasto_fijo", "gasto_variable", "gasto_ajeno"]),
      ),
    )
    .groupBy(movimientos.periodo, movimientos.fecha, movimientos.tipo, categorias.id, categorias.nombre, categorias.icono);
  const grupos = new Map<string, { nombre: string; icono: string | null; filtro: string | null; actualCent: number; previoCent: number }>();
  for (const f of filas) {
    const esActual = anioDe(f.periodo) === anio;
    if (!esActual && !dentro(f, p.cortePrevio)) continue;
    const ajeno = f.tipo === "gasto_ajeno";
    const clave = ajeno ? "ajeno" : String(f.id);
    const g = grupos.get(clave) ?? {
      nombre: ajeno ? "Gastos ajenos" : f.nombre ?? "Sin categoría",
      icono: ajeno ? "ajeno" : f.icono,
      /** Para verlos en Movimientos. Los ajenos no tienen filtro propio. */
      filtro: ajeno ? null : f.id ? `categoria=${f.id}` : "categoria=ninguna&tipo=gasto",
      actualCent: 0,
      previoCent: 0,
    };
    g[esActual ? "actualCent" : "previoCent"] += f.total;
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((a, b) => b.actualCent - a.actualCent || b.previoCent - a.previoCent);
}

export type CategoriaDeAnio = Awaited<ReturnType<typeof getCategoriasDeAnio>>[number];
