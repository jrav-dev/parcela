// El dinero son siempre céntimos enteros. Solo se convierte a euros para mostrarlo.

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" });
const eurosRedondos = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  useGrouping: "always",
  maximumFractionDigits: 0,
});

export const formatEuros = (cent: number) => euros.format(cent / 100);
export const formatEurosRedondos = (cent: number) => eurosRedondos.format(cent / 100);

/** "+455,06 €" o "−303,12 €" */
export function formatConSigno(cent: number) {
  if (cent === 0) return formatEuros(0);
  return `${cent > 0 ? "+" : "−"}${formatEuros(Math.abs(cent))}`;
}

/** Acepta "12,50", "12.50", "1.385,11" y "1385". Devuelve null si no es un importe. */
export function parseImporte(texto: string): number | null {
  const t = texto.replace(/[€\s\u00a0]/g, "");
  let normal: string;
  if (/^(\d+|\d{1,3}(\.\d{3})+),\d{1,2}$/.test(t)) normal = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) normal = t.replace(/\./g, "");
  else if (/^\d+(\.\d{1,2})?$/.test(t)) normal = t;
  else return null;
  return Math.round(Number(normal) * 100);
}
