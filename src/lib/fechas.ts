// Fechas como texto: "YYYY-MM-DD" para días y "YYYY-MM" para meses (periodos).

const diaMadrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });

/** Hoy en España, aunque el servidor vaya en UTC. */
export const hoy = (ahora: Date = new Date()) => diaMadrid.format(ahora);

export function sumarMeses(periodo: string, n: number) {
  const [a, m] = periodo.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7);
}

const formato = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-ES", { ...opciones, timeZone: "UTC" });
const mes = formato({ month: "short" });
const mesSolo = formato({ month: "long" });
const mesYAnio = formato({ month: "long", year: "numeric" });
const dia = formato({ day: "numeric", month: "short" });

export const mesCorto = (periodo: string) => mes.format(new Date(`${periodo}-01`));
/** "marzo", a partir de un mes o de un día. */
export const mesNombre = (fecha: string) => mesSolo.format(new Date(`${fecha.slice(0, 7)}-01`));
export const mesLargo = (periodo: string) => {
  const t = mesYAnio.format(new Date(`${periodo}-01`));
  return t[0].toUpperCase() + t.slice(1);
};
const diaCompleto = formato({ weekday: "long", day: "numeric", month: "long" });
export const diaLargo = (fecha: string) => {
  const t = diaCompleto.format(new Date(fecha));
  return t[0].toUpperCase() + t.slice(1);
};
export const diaCorto = (fecha: string) => dia.format(new Date(fecha));

/** El mes pedido en la URL si existe entre los disponibles; si no, el actual o, si no está, el último. */
export function elegirMes(pedido: string | string[] | undefined, disponibles: string[], actual: string) {
  if (typeof pedido === "string" && disponibles.includes(pedido)) return pedido;
  return disponibles.includes(actual) ? actual : disponibles.at(-1);
}

/** Todos los meses seguidos desde el primero hasta el más tardío de los otros dos. */
export function mesesEntre(primero: string, ...otros: (string | null)[]) {
  const fin = otros.reduce<string>((a, b) => (b && b > a ? b : a), primero);
  const meses = [primero];
  while (meses.at(-1)! < fin) meses.push(sumarMeses(meses.at(-1)!, 1));
  return meses;
}

/** Los meses que se pueden mirar: desde el primero con datos hasta el actual, o más si hay algo apuntado. */
export const mesesVisibles = (conDatos: string[], actual: string) =>
  conDatos.length ? mesesEntre(conDatos[0], conDatos.at(-1)!, actual) : [];

/** "YYYY-MM-DD" de un día que existe (el 30 de febrero no) y de este siglo. */
export function esFecha(texto: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(texto)) return false;
  const d = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === texto;
}
