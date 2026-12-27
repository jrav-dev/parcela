/**
 * Tope para dibujar las barras cuando un mes deja diminutos a los demás (una herencia, una venta).
 * Devuelve null si todas caben bien.
 */
export function topeDeBarras(valores: number[]) {
  if (valores.length < 4) return null;
  const [mayor, segundo] = valores.map(Math.abs).sort((a, b) => b - a);
  return segundo > 0 && mayor > segundo * 4 ? Math.round(segundo * 1.5) : null;
}
