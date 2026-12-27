"use client";

import { Select, Text } from "@mantine/core";
import { useState } from "react";
import { cambiarElegidos } from "@/app/(app)/movimientos/acciones";
import { aplicarCambios, claseDe, type Cambios, type Clase } from "@/lib/cambios";
import type { Movimiento, Opciones } from "@/lib/consultas";
import { useGuardado } from "./usar-guardado";
import { Formulario } from "./ventana";

type Props = { elegidos: Movimiento[]; redondeos: number; opciones: Opciones; alTerminar: () => void };

const NADA = "Sin cambios";
/** De la elección a su cambio: «nada» quita el valor y vacío lo deja como está. */
const leer = (v: string | null) => (v === null ? undefined : v === "nada" ? null : Number(v));
const escribir = (v: number | null | undefined) => (v === undefined ? null : v === null ? "nada" : String(v));

export function CambiarElegidos({ elegidos, redondeos, opciones, alTerminar }: Props) {
  const [c, setC] = useState<Cambios>({});
  const { errores, enviando, guardar, limpiar } = useGuardado();

  // Cada campo se ofrece solo si vale para todos tal como van a quedar.
  const clases = new Set(elegidos.map((m) => c.clase ?? claseDe(m.tipo)));
  const clase = clases.size === 1 ? [...clases][0] : null;
  const hayAjenos = elegidos.some((m) => m.tipo === "gasto_ajeno" && (c.clase ?? "gasto") === "gasto");
  const conCategoria = clase && clase !== "traspaso" && !hayAjenos;
  const seConvierten = (de: Clase) => c.clase === "traspaso" && elegidos.some((m) => claseDe(m.tipo) === de);

  const sinApartado = { ...c, apartadoId: undefined };
  const quedan = elegidos.map((m) => aplicarCambios(m, sinApartado, opciones));
  const apartados = opciones.apartados.filter(
    (a) => !a.cerrado && quedan.every((q) => "valores" in q && [q.valores.cuentaId, q.valores.cuentaDestinoId].includes(a.cuentaId)),
  );
  const pierden = (campo: "categoriaId" | "apartadoId") =>
    c[campo] !== undefined ? 0 : quedan.filter((q, i) => "valores" in q && elegidos[i][campo] && !q.valores[campo]).length;
  const avisos = [
    [pierden("categoriaId"), "su categoría, porque no vale para el nuevo tipo"],
    [pierden("apartadoId"), "su apartado, porque es de otra cuenta"],
  ].filter(([n]) => n);

  function cambiar(cambio: Partial<Cambios>) {
    limpiar();
    // Al cambiar de tipo o de cuenta, lo elegido después puede no valer ya.
    if ("clase" in cambio) cambio = { cuentaId: undefined, cuentaDestinoId: undefined, categoriaId: undefined, ...cambio };
    if (!("categoriaId" in cambio) || "clase" in cambio) cambio = { apartadoId: undefined, ...cambio };
    setC((antes) => ({ ...antes, ...cambio }));
  }

  const cuentas = opciones.cuentas.filter((x) => x.activa).map((x) => ({ value: String(x.id), label: x.nombre }));
  const categorias = [
    { grupo: "gasto_variable", group: "Gastos variables" },
    { grupo: "gasto_fijo", group: "Gastos fijos" },
    { grupo: "ingreso", group: "Ingresos" },
  ]
    .filter(({ grupo }) => (grupo === "ingreso") === (clase === "ingreso"))
    .map(({ grupo, group }) => ({
      group,
      items: opciones.categorias.filter((x) => x.grupo === grupo).map((x) => ({ value: String(x.id), label: x.nombre })),
    }));
  const n = elegidos.length;
  const comun = { size: "md", clearable: true, placeholder: NADA } as const;

  return (
    <Formulario
      alEnviar={() => guardar(() => cambiarElegidos(elegidos.map((m) => m.id), c), n === 1 ? "Movimiento cambiado" : `${n} movimientos cambiados`, alTerminar)}
      enviando={enviando}
      boton={n === 1 ? "Cambiar este" : `Cambiar los ${n}`}
      error={errores.general}
    >
      <Select
        {...comun}
        label="Tipo"
        value={c.clase ?? null}
        onChange={(v) => cambiar({ clase: (v as Clase | null) ?? undefined })}
        data={[
          { value: "gasto", label: "Gasto" },
          { value: "ingreso", label: "Ingreso" },
          { value: "traspaso", label: "Traspaso" },
        ]}
      />
      <Select
        {...comun}
        label={clase === "traspaso" ? "Desde" : "Cuenta"}
        placeholder={seConvierten("ingreso") ? "Elige una cuenta" : NADA}
        value={escribir(c.cuentaId)}
        onChange={(v) => cambiar({ cuentaId: leer(v) ?? undefined })}
        data={cuentas}
        error={errores.cuentaId}
      />
      {clase === "traspaso" && (
        <Select
          {...comun}
          label="Hacia"
          description={seConvierten("ingreso") ? "Si no eliges, van a la cuenta en la que estaban." : undefined}
          placeholder={seConvierten("gasto") ? "Elige una cuenta" : NADA}
          value={escribir(c.cuentaDestinoId)}
          onChange={(v) => cambiar({ cuentaDestinoId: leer(v) ?? undefined })}
          data={cuentas}
          error={errores.cuentaDestinoId}
        />
      )}
      {conCategoria && (
        <Select
          {...comun}
          label="Categoría"
          searchable
          nothingFoundMessage="Ninguna coincide"
          value={escribir(c.categoriaId)}
          onChange={(v) => cambiar({ categoriaId: leer(v) })}
          data={[{ value: "nada", label: "Sin categoría" }, ...categorias]}
          error={errores.categoriaId}
        />
      )}
      {apartados.length > 0 && (
        <Select
          {...comun}
          label="Apartado"
          value={escribir(c.apartadoId)}
          onChange={(v) => setC((antes) => ({ ...antes, apartadoId: leer(v) }))}
          data={[{ value: "nada", label: "Libre" }, ...apartados.map((a) => ({ value: String(a.id), label: a.nombre }))]}
          error={errores.apartadoId}
        />
      )}
      {!clase && <Text size="sm" c="dimmed">Para cambiar la categoría, elige solo gastos o solo ingresos.</Text>}
      {clase === "gasto" && hayAjenos && <Text size="sm" c="dimmed">Hay gastos ajenos, que no llevan categoría.</Text>}
      {avisos.map(([cuantos, que]) => (
        <Text key={que} size="sm">{cuantos === 1 ? "Uno perderá" : `${cuantos} perderán`} {que}.</Text>
      ))}
      {redondeos > 0 && (
        <Text size="sm" c="dimmed">
          {redondeos === 1 ? "El redondeo elegido no se cambia: sigue" : `Los ${redondeos} redondeos elegidos no se cambian: siguen`} a su gasto.
        </Text>
      )}
    </Formulario>
  );
}
