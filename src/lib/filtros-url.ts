import type { FiltroMovimientos } from "./consultas";

type Parametros = Record<string, string | string[] | undefined>;

const entero = (v: string | undefined) => (v && /^[1-9]\d{0,8}$/.test(v) ? Number(v) : undefined);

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
  return { filtro, todosLosMeses: uno("todo") === "1", filtrando: Object.values(filtro).some((v) => v !== undefined) };
}
