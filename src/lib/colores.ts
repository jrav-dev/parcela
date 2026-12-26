/** Colores de los apartados. Cada uno conserva el suyo en toda la app. */
const PALETA = [
  { fondo: "#00717a", texto: "#ffffff" },
  { fondo: "#bf4a22", texto: "#ffffff" },
  { fondo: "#efb53a", texto: "#1b1505" },
  { fondo: "#8d5797", texto: "#ffffff" },
  { fondo: "#3563a8", texto: "#ffffff" },
  { fondo: "#5f7526", texto: "#ffffff" },
];

export const colorApartado = (indice: number) => PALETA[indice % PALETA.length];
