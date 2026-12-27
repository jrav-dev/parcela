import { and, asc, eq, ne, or, sql } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import { categorias, movimientos } from "@/db/schema";
import { sumarMeses } from "./fechas";

/** Lo que pasó en un día y cuenta para un mes. Los gastos van en negativo; los traspasos, con su signo. */
export type DiaDeCuenta = {
  periodo: string;
  fecha: string;
  ingresosCent: number;
  extraCent: number;
  gastosCent: number;
  traspasosCent: number;
};

export type Desglose = { entradasCent: number; extraCent: number; gastosCent: number; traspasosCent: number; quedaCent: number };

/**
 * Movimientos sumados por día de una cuenta, o de todas si no se indica.
 * En una cuenta cuenta todo lo que cambia su saldo, también traspasos y extraordinarios.
 * En el conjunto, los traspasos se anulan y los extraordinarios van aparte, como en el panel.
 */
export async function getDias(db: BaseDatos, userId: string, cuentaId: number | null): Promise<DiaDeCuenta[]> {
  const suma = (cond: ReturnType<typeof sql>, signo = sql`1`) =>
    sql<number>`COALESCE(SUM(CASE WHEN ${cond} THEN ${signo} * ${movimientos.importeCent} ELSE 0 END), 0)`.mapWith(Number);
  const extra = sql`COALESCE(${categorias.extraordinaria}, false)`;
  return db
    .select({
      periodo: movimientos.periodo,
      fecha: movimientos.fecha,
      ingresosCent: suma(sql`${movimientos.tipo} = 'ingreso' AND NOT ${extra}`),
      extraCent: suma(sql`${movimientos.tipo} = 'ingreso' AND ${extra}`),
      gastosCent: suma(sql`${movimientos.tipo} IN ('gasto_fijo', 'gasto_variable', 'gasto_ajeno')`, sql`-1`),
      traspasosCent: suma(
        sql`${movimientos.tipo} = 'traspaso'`,
        sql`CASE WHEN ${movimientos.cuentaDestinoId} = ${cuentaId}::int THEN 1 ELSE -1 END`,
      ),
    })
    .from(movimientos)
    .leftJoin(categorias, and(eq(categorias.id, movimientos.categoriaId), eq(categorias.userId, userId)))
    .where(
      and(
        eq(movimientos.userId, userId),
        cuentaId === null
          ? ne(movimientos.tipo, "traspaso")
          : or(eq(movimientos.cuentaId, cuentaId), eq(movimientos.cuentaDestinoId, cuentaId)),
      ),
    )
    .groupBy(movimientos.periodo, movimientos.fecha)
    .orderBy(asc(movimientos.periodo), asc(movimientos.fecha));
}

const diasDelMes = (periodo: string) => Number(new Date(Date.parse(`${sumarMeses(periodo, 1)}-01`) - 1).toISOString().slice(8, 10));

/** Día del mes en el que se nota un movimiento: la nómina del 30 anterior está desde el día 1. */
function diaDe(d: DiaDeCuenta) {
  const mes = d.fecha.slice(0, 7);
  if (mes < d.periodo) return 1;
  return mes > d.periodo ? diasDelMes(d.periodo) : Number(d.fecha.slice(8));
}

function sumar(dias: DiaDeCuenta[], conExtra: boolean): Desglose {
  const t = { entradasCent: 0, extraCent: 0, gastosCent: 0, traspasosCent: 0, quedaCent: 0 };
  for (const d of dias) {
    t.entradasCent += d.ingresosCent + (conExtra ? d.extraCent : 0);
    t.extraCent += d.extraCent;
    t.gastosCent += d.gastosCent;
    t.traspasosCent += d.traspasosCent;
  }
  t.quedaCent = t.entradasCent + t.gastosCent + t.traspasosCent;
  return t;
}

/** Todos los meses desde el primero con datos, aunque alguno no tenga movimientos. */
export function mesesSeguidos(dias: DiaDeCuenta[], hasta: string | null) {
  if (!dias.length) return [];
  const ultimo = dias.at(-1)!.periodo;
  const fin = hasta && hasta > ultimo ? hasta : ultimo;
  const meses = [dias[0].periodo];
  while (meses.at(-1)! < fin) meses.push(sumarMeses(meses.at(-1)!, 1));
  return meses;
}

/** Lo que quedó cada mes. `conExtra`: si los ingresos extraordinarios cuentan. */
export function resumirMeses(dias: DiaDeCuenta[], meses: string[], conExtra: boolean) {
  const porMes = Map.groupBy(dias, (d) => d.periodo);
  return meses.map((periodo) => ({ periodo, ...sumar(porMes.get(periodo) ?? [], conExtra) }));
}

/**
 * Un mes frente al anterior. Si es el mes en curso, el anterior se corta en el mismo día,
 * para comparar lo que llevas con lo que llevabas entonces.
 */
export function compararMes(dias: DiaDeCuenta[], periodo: string, hoy: string, conExtra: boolean) {
  const mesActual = hoy.slice(0, 7);
  const estado = periodo === mesActual ? ("en curso" as const) : periodo < mesActual ? ("cerrado" as const) : ("futuro" as const);
  const previo = sumarMeses(periodo, -1);
  const largo = diasDelMes(periodo);
  const largoPrevio = diasDelMes(previo);
  const corte = estado === "en curso" ? Number(hoy.slice(8)) : estado === "cerrado" ? largo : 1;

  const suyos = dias.filter((d) => d.periodo === periodo);
  const hayPrevio = estado !== "futuro" && dias.length > 0 && dias[0].periodo <= previo;
  const delPrevio = hayPrevio ? dias.filter((d) => d.periodo === previo) : [];
  // El último día del mes se compara con el mes anterior entero, aunque sea más largo.
  const cortePrevio = corte >= largo || corte >= largoPrevio ? largoPrevio : corte;

  const acumular = (lista: DiaDeCuenta[], tope: number) => {
    const porDia = Array<number>(tope).fill(0);
    // Lo apuntado con fecha posterior a hoy ya cuenta en el saldo: se ve en el último punto.
    for (const d of lista) porDia[Math.min(diaDe(d), tope) - 1] += sumar([d], conExtra).quedaCent;
    let total = 0;
    return porDia.map((cent) => (total += cent));
  };
  const lineaActual = acumular(suyos, corte);
  const lineaPrevia = hayPrevio ? acumular(delPrevio, largoPrevio) : [];

  return {
    estado,
    actual: sumar(suyos, conExtra),
    previo: hayPrevio
      ? {
          periodo: previo,
          /** Día en el que se corta, o null si se compara el mes entero. */
          dia: cortePrevio < largoPrevio ? cortePrevio : null,
          entonces: sumar(delPrevio.filter((d) => diaDe(d) <= cortePrevio), conExtra),
          finalCent: sumar(delPrevio, conExtra).quedaCent,
        }
      : null,
    linea: Array.from({ length: Math.max(largo, lineaPrevia.length) }, (_, i) => ({
      dia: i + 1,
      actualCent: lineaActual[i] ?? null,
      previoCent: lineaPrevia[i] ?? null,
    })),
  };
}

export type Comparacion = ReturnType<typeof compararMes>;
