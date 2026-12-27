import type { TipoMovimiento } from "@/db/schema";
import type { Opciones } from "./consultas";

// Sin acceso a la base de datos: lo usan el servidor y la ventana de cambios.

/** Los movimientos que se pueden ver, y por tanto elegir, a la vez. */
export const MAX_ELEGIDOS = 300;

export type Clase = "gasto" | "ingreso" | "traspaso";
export const claseDe = (t: TipoMovimiento): Clase => (t === "ingreso" || t === "traspaso" ? t : "gasto");

/** Lo que se cambia en varios movimientos a la vez. Lo que falta se queda como está. */
export type Cambios = {
  clase?: Clase;
  cuentaId?: number;
  /** Solo se tiene en cuenta en los traspasos. */
  cuentaDestinoId?: number;
  categoriaId?: number | null;
  apartadoId?: number | null;
};

export type Cambiable = {
  tipo: TipoMovimiento;
  cuentaId: number;
  cuentaDestinoId: number | null;
  categoriaId: number | null;
  apartadoId: number | null;
};

export type ErroresCambios = Partial<Record<keyof Cambios | "general", string>>;

/** Cómo queda un movimiento con esos cambios, o por qué no se puede. */
export function aplicarCambios(m: Cambiable, c: Cambios, opciones: Opciones): { valores: Cambiable } | { errores: ErroresCambios } {
  const errores = (e: ErroresCambios) => ({ errores: e });
  const antes = claseDe(m.tipo);
  const clase = c.clase ?? antes;
  const n: Cambiable = { ...m };

  if (clase !== antes) {
    n.tipo = clase === "gasto" ? "gasto_variable" : clase;
    n.categoriaId = null;
    // El dinero sigue moviéndose en el mismo sentido: un ingreso pasa a ser un traspaso hacia su cuenta.
    if (clase === "traspaso") {
      const origen = c.cuentaId ?? (antes === "gasto" ? m.cuentaId : null);
      const destino = c.cuentaDestinoId ?? (antes === "ingreso" ? m.cuentaId : null);
      if (!origen) return errores({ cuentaId: "Elige de qué cuenta salen" });
      if (!destino) return errores({ cuentaDestinoId: "Elige a qué cuenta van" });
      n.cuentaId = origen;
      n.cuentaDestinoId = destino;
    } else {
      n.cuentaId = c.cuentaId ?? (antes === "traspaso" && clase === "ingreso" ? m.cuentaDestinoId! : m.cuentaId);
      n.cuentaDestinoId = null;
    }
  } else {
    n.cuentaId = c.cuentaId ?? m.cuentaId;
    if (clase === "traspaso") n.cuentaDestinoId = c.cuentaDestinoId ?? m.cuentaDestinoId;
  }
  if (n.cuentaDestinoId === n.cuentaId) {
    return errores({ cuentaDestinoId: "Algún traspaso saldría y entraría en la misma cuenta" });
  }
  const suyas = [n.cuentaId, n.cuentaDestinoId];
  if (suyas.some((id) => id !== null && !opciones.cuentas.some((x) => x.id === id))) return errores({ cuentaId: "Esa cuenta no existe" });

  if (c.categoriaId !== undefined) {
    if (clase === "traspaso" || n.tipo === "gasto_ajeno") return errores({ categoriaId: "Los traspasos y los gastos ajenos no llevan categoría" });
    const categoria = opciones.categorias.find((x) => x.id === c.categoriaId);
    if (c.categoriaId && !categoria) return errores({ categoriaId: "Esa categoría no existe" });
    if (categoria && (categoria.grupo === "ingreso") !== (clase === "ingreso")) {
      return errores({ categoriaId: clase === "ingreso" ? "Elige una categoría de ingreso" : "Elige una categoría de gasto" });
    }
    n.categoriaId = c.categoriaId;
    if (categoria && categoria.grupo !== "ingreso") n.tipo = categoria.grupo;
  }

  const encaja = (id: number) => suyas.includes(opciones.apartados.find((a) => a.id === id)?.cuentaId ?? -1);
  if (c.apartadoId) {
    if (!encaja(c.apartadoId)) return errores({ apartadoId: "Ese apartado no es de la cuenta de todos" });
    n.apartadoId = c.apartadoId;
  } else if (c.apartadoId === null || (n.apartadoId && !encaja(n.apartadoId))) {
    n.apartadoId = null;
  }
  return { valores: n };
}
