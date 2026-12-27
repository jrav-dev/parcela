import { sumarMeses } from "./fechas";

/** Cuándo toca un repetido. Todo son textos: "YYYY-MM" para meses y "YYYY-MM-DD" para días. */
export type Ritmo = { frecuencia: "mensual" | "anual"; dia: number; desde: string };

/** Como mucho se recuperan los últimos 12 meses, por si alguien vuelve después de mucho tiempo. */
const MESES_ATRAS = 12;

export function diaEnMes(mes: string, dia: number) {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

export const tocaEn = (r: Ritmo, mes: string) =>
  mes >= r.desde && (r.frecuencia === "mensual" || mes.slice(5) === r.desde.slice(5));

/** Fechas que ya han llegado y nadie ha resuelto, de la más antigua a la más nueva. */
export function vencidas(r: Ritmo, hechos: Set<string>, hoy: string) {
  const fechas: string[] = [];
  const actual = hoy.slice(0, 7);
  let mes = r.desde;
  const tope = sumarMeses(actual, -MESES_ATRAS);
  if (mes < tope) mes = tope;
  for (; mes <= actual; mes = sumarMeses(mes, 1)) {
    if (!tocaEn(r, mes) || hechos.has(mes)) continue;
    const fecha = diaEnMes(mes, r.dia);
    if (fecha <= hoy) fechas.push(fecha);
  }
  return fechas;
}

/** La siguiente fecha futura sin resolver. */
export function siguiente(r: Ritmo, hechos: Set<string>, hoy: string) {
  let mes = r.desde > hoy.slice(0, 7) ? r.desde : hoy.slice(0, 7);
  for (let i = 0; i < 26; i++, mes = sumarMeses(mes, 1)) {
    const fecha = diaEnMes(mes, r.dia);
    if (tocaEn(r, mes) && !hechos.has(mes) && fecha > hoy) return fecha;
  }
  return null;
}
