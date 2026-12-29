import type { FiltroMovimientos } from "./consultas";

type Parametros = Record<string, string | string[] | undefined>;

const entero = (v: string | undefined) => (v && /^[1-9]\d{0,8}$/.test(v) ? Number(v) : undefined);

/** Movimientos que se cargan cada vez. */
export const POR_TANDA = 300;
const MAX_TANDAS = 20;

/** Traduce la URL a filtros. Lo que no se entiende se ignora. */
export function leerFiltros(sp: Parametros) {
  const uno = (k: string) => (typeof sp[k] === "string" ? sp[k].trim() || undefined : undefined);
  const tipo = uno("tipo");
  const filtro: FiltroMovimientos = {
    texto: uno("q")?.slice(0, 60),
    clase: tipo === "gasto" || tipo === "ingreso" || tipo === "traspaso" ? tipo : undefined,
    cuentaId: entero(uno("cuenta")),
    categoriaId: uno("categoria") === "ninguna" ? "ninguna" : entero(uno("categoria")),
  };
  const todosLosMeses = uno("todo") === "1";
  const anio = /^20\d{2}$/.test(uno("anio") ?? "") ? Number(uno("anio")) : undefined;
  return {
    filtro,
    todosLosMeses,
    /** Un año entero, salvo que se pidan todos los meses. */
    anio: todosLosMeses ? undefined : anio,
    tandas: Math.min(entero(uno("tandas")) ?? 1, MAX_TANDAS),
    filtrando: Object.values(filtro).some((v) => v !== undefined),
  };
}
