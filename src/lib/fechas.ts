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
const mesYAnio = formato({ month: "long", year: "numeric" });
const dia = formato({ day: "numeric", month: "short" });

export const mesCorto = (periodo: string) => mes.format(new Date(`${periodo}-01`));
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

/** El mes pedido en la URL si existe entre los disponibles; si no, el último. */
export function elegirMes(pedido: string | string[] | undefined, disponibles: string[]) {
  return typeof pedido === "string" && disponibles.includes(pedido) ? pedido : disponibles.at(-1);
}
