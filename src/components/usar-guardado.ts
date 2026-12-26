"use client";

import { notifications } from "@mantine/notifications";
import { useState, useTransition } from "react";
import type { ErroresCuenta, ResultadoCuenta } from "@/lib/cuentas";

/** Envía una acción, muestra sus errores y avisa cuando sale bien. */
export function useGuardado() {
  const [errores, setErrores] = useState<ErroresCuenta>({});
  const [enviando, enviar] = useTransition();
  const guardar = (accion: () => Promise<ResultadoCuenta>, aviso: string, alTerminar?: (id: number) => void) =>
    enviar(async () => {
      const r = await accion().catch(() => null);
      if (!r) return setErrores({ general: "No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo." });
      if (!r.ok) return setErrores(r.errores);
      setErrores({});
      notifications.show({ message: aviso, color: "petroleo" });
      alTerminar?.(r.id);
    });
  return { errores, enviando, guardar, limpiar: () => setErrores({}) };
}
