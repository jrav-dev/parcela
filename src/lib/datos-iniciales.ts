import { eq } from "drizzle-orm";
import type { BaseDatos } from "@/db";
import {
  apartados,
  categorias,
  cuentas,
  movimientos,
  reasignaciones,
  repetidos,
  type GrupoCategoria,
  type TipoCuenta,
  type TipoMovimiento,
} from "@/db/schema";
import { hoy as hoyEnEspana, sumarMeses } from "./fechas";

const CATEGORIAS: { nombre: string; grupo: GrupoCategoria; icono: string; extraordinaria?: boolean }[] = [
  { nombre: "Nómina", grupo: "ingreso", icono: "nomina" },
  { nombre: "Intereses", grupo: "ingreso", icono: "intereses" },
  { nombre: "Extraordinario", grupo: "ingreso", icono: "extra", extraordinaria: true },
  { nombre: "Otros", grupo: "ingreso", icono: "otros" },
  { nombre: "Alquiler", grupo: "gasto_fijo", icono: "casa" },
  { nombre: "Suministros", grupo: "gasto_fijo", icono: "luz" },
  { nombre: "Suscripciones", grupo: "gasto_fijo", icono: "suscripcion" },
  { nombre: "Transporte", grupo: "gasto_fijo", icono: "transporte" },
  { nombre: "Supermercado", grupo: "gasto_variable", icono: "super" },
  { nombre: "Restaurantes", grupo: "gasto_variable", icono: "restaurante" },
  { nombre: "Ocio", grupo: "gasto_variable", icono: "ocio" },
  { nombre: "Ropa", grupo: "gasto_variable", icono: "ropa" },
  { nombre: "Salud", grupo: "gasto_variable", icono: "salud" },
  { nombre: "Viajes", grupo: "gasto_variable", icono: "viaje" },
  { nombre: "Hogar", grupo: "gasto_variable", icono: "hogar" },
  { nombre: "Otros", grupo: "gasto_variable", icono: "otros" },
];

const clave = (nombre: string, grupo: string) => `${grupo}/${nombre}`;

/** Categorías de partida para cualquier cuenta nueva. */
export async function crearCategorias(db: BaseDatos, userId: string) {
  const filas = await db
    .insert(categorias)
    .values(CATEGORIAS.map((c, orden) => ({ ...c, userId, orden })))
    .returning({ id: categorias.id, nombre: categorias.nombre, grupo: categorias.grupo });
  return new Map(filas.map((c) => [clave(c.nombre, c.grupo), c.id]));
}

// ─── Demo ────────────────────────────────────────────────────────────────────
// Todo lo que sigue es inventado: personas, importes y comercios no son reales.

const CUENTAS_DEMO: { nombre: string; tipo: TipoCuenta; saldoInicialCent: number }[] = [
  { nombre: "Nómina", tipo: "corriente", saldoInicialCent: 142000 },
  { nombre: "Ahorro", tipo: "ahorro", saldoInicialCent: 460000 },
  { nombre: "Día a día", tipo: "corriente", saldoInicialCent: 18000 },
];

const COMPRAS: [categoria: string, descripcion: string, min: number, max: number][] = [
  ["Supermercado", "Compra semanal", 3800, 8200],
  ["Supermercado", "Frutería", 900, 2100],
  ["Restaurantes", "Menú del día", 1250, 1650],
  ["Restaurantes", "Cena con amigos", 2200, 4100],
  ["Restaurantes", "Café", 180, 420],
  ["Ocio", "Cine", 850, 1900],
  ["Ocio", "Libro", 1200, 2400],
  ["Ropa", "Zapatillas", 4500, 8900],
  ["Salud", "Farmacia", 450, 2300],
  ["Hogar", "Ferretería", 700, 3200],
];

/** Números pseudoaleatorios repetibles, para que la demo sea siempre la misma. */
function azar(semilla: number) {
  return () => {
    semilla = (semilla + 0x6d2b79f5) | 0;
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Un año de movimientos ficticios que termina hoy. */
export async function crearDemo(db: BaseDatos, userId: string, hoy = hoyEnEspana()) {
  const cat = await crearCategorias(db, userId);
  const filasCuenta = await db
    .insert(cuentas)
    .values(CUENTAS_DEMO.map((c, orden) => ({ ...c, userId, orden })))
    .returning({ id: cuentas.id, nombre: cuentas.nombre });
  const cta = new Map(filasCuenta.map((c) => [c.nombre, c.id]));
  const ahorro = cta.get("Ahorro")!;
  await db.update(cuentas).set({ redondeoDestinoId: ahorro }).where(eq(cuentas.id, cta.get("Día a día")!));

  const filasApartado = await db
    .insert(apartados)
    .values([
      { userId, cuentaId: ahorro, nombre: "Colchón", objetivoCent: 600000, orden: 0 },
      { userId, cuentaId: ahorro, nombre: "Viaje a Lisboa", objetivoCent: 120000, orden: 1 },
      { userId, cuentaId: ahorro, nombre: "Portátil nuevo", objetivoCent: 150000, orden: 2 },
      { userId, cuentaId: ahorro, nombre: "Intereses", recibeIntereses: true, orden: 3 },
    ])
    .returning({ id: apartados.id, nombre: apartados.nombre });
  const ap = new Map(filasApartado.map((a) => [a.nombre, a.id]));

  const r = azar(20260);
  const entre = (min: number, max: number) => Math.round(min + r() * (max - min));
  const filas: (typeof movimientos.$inferInsert)[] = [];
  const mesActual = hoy.slice(0, 7);

  const apuntar = (
    periodo: string,
    dia: number,
    tipo: TipoMovimiento,
    cuenta: string,
    importeCent: number,
    extra: { categoria?: [string, GrupoCategoria]; descripcion?: string; destino?: string; apartado?: string } = {},
  ) => {
    const fecha = `${periodo}-${String(dia).padStart(2, "0")}`;
    if (fecha > hoy) return;
    filas.push({
      userId,
      fecha,
      periodo,
      tipo,
      cuentaId: cta.get(cuenta)!,
      cuentaDestinoId: extra.destino ? cta.get(extra.destino)! : null,
      categoriaId: extra.categoria ? cat.get(clave(...extra.categoria))! : null,
      apartadoId: extra.apartado ? ap.get(extra.apartado)! : null,
      importeCent,
      descripcion: extra.descripcion ?? null,
    });
  };

  for (let i = 11; i >= 0; i--) {
    const p = sumarMeses(mesActual, -i);
    const invierno = ["11", "12", "01", "02"].includes(p.slice(5));

    apuntar(p, 1, "ingreso", "Nómina", 198500, { categoria: ["Nómina", "ingreso"] });
    apuntar(p, 1, "gasto_fijo", "Nómina", 64000, { categoria: ["Alquiler", "gasto_fijo"] });
    apuntar(p, 1, "traspaso", "Nómina", 45000, { destino: "Día a día", descripcion: "Para el mes" });
    apuntar(p, 2, "traspaso", "Nómina", 15000, { destino: "Ahorro", apartado: "Colchón" });
    apuntar(p, 2, "traspaso", "Nómina", 10000, { destino: "Ahorro", apartado: "Viaje a Lisboa" });
    apuntar(p, 2, "traspaso", "Nómina", 8000, { destino: "Ahorro", apartado: "Portátil nuevo" });
    apuntar(p, 4, "gasto_fijo", "Nómina", 2200, { categoria: ["Transporte", "gasto_fijo"], descripcion: "Abono" });
    apuntar(p, 5, "gasto_fijo", "Nómina", 1099, { categoria: ["Suscripciones", "gasto_fijo"], descripcion: "Música" });
    apuntar(p, 8, "gasto_fijo", "Nómina", 1399, { categoria: ["Suscripciones", "gasto_fijo"], descripcion: "Series" });
    const luz = invierno ? entre(8500, 11800) : entre(4200, 6300);
    // La de este mes se deja sin apuntar: así la demo enseña cómo se confirma un repetido.
    if (i > 0) apuntar(p, 10, "gasto_fijo", "Nómina", luz, { categoria: ["Suministros", "gasto_fijo"], descripcion: "Luz y gas" });
    apuntar(p, 12, "gasto_fijo", "Nómina", 3500, { categoria: ["Suministros", "gasto_fijo"], descripcion: "Internet" });
    if (i % 2 === 0) apuntar(p, 14, "gasto_ajeno", "Día a día", entre(2500, 7000), { descripcion: "Regalo a medias" });

    for (let n = 0; n < 11; n++) {
      const [categoria, descripcion, min, max] = COMPRAS[Math.floor(r() * COMPRAS.length)];
      apuntar(p, entre(1, 28), "gasto_variable", "Día a día", entre(min, max), {
        categoria: [categoria, "gasto_variable"],
        descripcion,
      });
    }
    apuntar(p, 28, "ingreso", "Ahorro", 900 + (11 - i) * 45, {
      categoria: ["Intereses", "ingreso"],
      apartado: "Intereses",
    });
  }

  apuntar(sumarMeses(mesActual, -7), 18, "ingreso", "Ahorro", 80000, {
    categoria: ["Extraordinario", "ingreso"],
    descripcion: "Devolución de la renta",
    apartado: "Colchón",
  });
  apuntar(sumarMeses(mesActual, -3), 21, "gasto_variable", "Ahorro", 38600, {
    categoria: ["Viajes", "gasto_variable"],
    descripcion: "Vuelos a Lisboa",
    apartado: "Viaje a Lisboa",
  });

  filas.sort((a, b) => a.fecha.localeCompare(b.fecha));
  await db.insert(movimientos).values(filas);
  await db.insert(reasignaciones).values({
    userId,
    fecha: `${sumarMeses(mesActual, -11)}-01`,
    destinoId: ap.get("Colchón")!,
    importeCent: 250000,
    nota: "Reparto inicial",
  });

  const repetir = (dia: number, categoria: string, importeCent: number, descripcion: string | null, automatico = true) => ({
    userId,
    tipo: "gasto_fijo" as const,
    cuentaId: cta.get("Nómina")!,
    categoriaId: cat.get(clave(categoria, "gasto_fijo"))!,
    importeCent,
    descripcion,
    frecuencia: "mensual" as const,
    dia,
    // Los automáticos ya están apuntados hasta hoy.
    desde: automatico && dia <= Number(hoy.slice(8)) ? sumarMeses(mesActual, 1) : mesActual,
    automatico,
  });
  const ultimaLuz = filas.findLast((m) => m.descripcion === "Luz y gas")!.importeCent;
  await db.insert(repetidos).values([
    repetir(1, "Alquiler", 64000, null),
    repetir(5, "Suscripciones", 1099, "Música"),
    repetir(8, "Suscripciones", 1399, "Series"),
    repetir(10, "Suministros", ultimaLuz, "Luz y gas", false),
    repetir(12, "Suministros", 3500, "Internet"),
  ]);
}
