"use client";

import { Group, SegmentedControl, Stack, Switch, Text } from "@mantine/core";
import type { Ref } from "react";
import type { TipoMovimiento } from "@/db/schema";
import { claseDe, type Clase } from "@/lib/cambios";
import type { Opciones } from "@/lib/consultas";
import type { DatosMovimiento, Errores } from "@/lib/movimientos";
import clases from "./formulario.module.css";
import { IconoCategoria } from "./icono-categoria";

/** Lo que tienen en común un movimiento y uno que se repite. */
export type DatosComunes = Omit<DatosMovimiento, "fecha" | "periodo" | "redondear">;

const apartadosDe = (datos: DatosComunes, inicial: DatosComunes, opciones: Opciones) =>
  opciones.apartados.filter(
    (a) =>
      (!a.cerrado || a.id === inicial.apartadoId) &&
      (a.cuentaId === datos.cuentaId || (datos.tipo === "traspaso" && a.cuentaId === datos.cuentaDestinoId)),
  );

/** Tras un cambio, quita la cuenta de destino o el apartado que ya no encajen. */
export function encajar<T extends DatosComunes>(datos: T, inicial: DatosComunes, opciones: Opciones): T {
  const n = { ...datos };
  if (n.cuentaDestinoId === n.cuentaId) n.cuentaDestinoId = null;
  if (n.apartadoId && !apartadosDe(n, inicial, opciones).some((a) => a.id === n.apartadoId)) n.apartadoId = null;
  return n;
}

type Props = {
  d: DatosComunes;
  inicial: DatosComunes;
  opciones: Opciones;
  errores: Errores;
  cambiar: (cambio: Partial<DatosComunes>) => void;
  importe: Ref<HTMLInputElement>;
  enfocar: boolean;
  /** Se enseña justo después de la cuenta. */
  trasCuenta?: React.ReactNode;
};

export function CamposMovimiento({ d, inicial, opciones, errores, cambiar, importe, enfocar, trasCuenta }: Props) {
  const clase = claseDe(d.tipo);
  const ajeno = d.tipo === "gasto_ajeno";

  // Se ofrecen las cuentas y apartados en uso, y también los que ya tenía.
  const cuentas = opciones.cuentas.filter((c) => c.activa || c.id === inicial.cuentaId || c.id === inicial.cuentaDestinoId);
  const apartados = apartadosDe(d, inicial, opciones);
  const nombreCuenta = (cuentaId: number) => opciones.cuentas.find((c) => c.id === cuentaId)?.nombre;
  const variasCuentas = new Set(apartados.map((a) => a.cuentaId)).size > 1;

  function cambiarClase(nueva: Clase) {
    if (nueva === clase) return;
    cambiar({ tipo: nueva === "gasto" ? "gasto_variable" : nueva, categoriaId: null, cuentaDestinoId: null, apartadoId: null });
  }

  function elegirCategoria(categoriaId: number | null) {
    const c = opciones.categorias.find((x) => x.id === categoriaId);
    const cambio: Partial<DatosComunes> = { categoriaId };
    if (c && c.grupo !== "ingreso") cambio.tipo = c.grupo;
    // Los intereses tienen su propio apartado, si la cuenta lo tiene.
    if (c?.grupo === "ingreso" && c.icono === "intereses" && !d.apartadoId) {
      cambio.apartadoId = apartados.find((a) => a.recibeIntereses && !a.cerrado)?.id ?? null;
    }
    cambiar(cambio);
  }

  // Primero las variables, que son las que más se apuntan a mano.
  const categorias = opciones.categorias
    .filter((c) => (c.grupo === "ingreso") === (clase === "ingreso"))
    .sort((a, b) => Number(a.grupo === "gasto_fijo") - Number(b.grupo === "gasto_fijo"));
  const signo = clase === "ingreso" ? "+" : clase === "gasto" ? "−" : null;

  return (
    <>
      <Stack gap="lg" align="center">
        <SegmentedControl
          size="md"
          fullWidth
          maw={400}
          w="100%"
          value={clase}
          onChange={(v) => cambiarClase(v as Clase)}
          aria-label="Tipo de movimiento"
          data={[
            { value: "gasto", label: "Gasto" },
            { value: "ingreso", label: "Ingreso" },
            { value: "traspaso", label: "Traspaso" },
          ]}
        />
        <div>
          <div className={clases.importe} style={{ color: clase === "ingreso" ? "var(--texto-positivo)" : undefined }}>
            {signo && <Text span inherit fz={36} aria-hidden>{signo}</Text>}
            <input
              ref={importe}
              aria-label="Importe en euros"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,00"
              autoFocus={enfocar}
              maxLength={14}
              value={d.importe}
              onChange={(e) => cambiar({ importe: e.target.value.replace(/[^\d.,]/g, "") })}
              aria-invalid={Boolean(errores.importe)}
              aria-describedby={errores.importe ? "error-importe" : undefined}
            />
            <Text span inherit fz={36} aria-hidden>€</Text>
          </div>
          <MensajeError id="error-importe" centrado>{errores.importe}</MensajeError>
        </div>
      </Stack>

      <Grupo titulo={clase === "traspaso" ? "Desde" : clase === "ingreso" ? "Entra en" : "Sale de"} error={errores.cuentaId}>
        <div className={clases.opciones}>
          {cuentas.map((c) => (
            <Opcion key={c.id} grupo="cuenta" marcada={d.cuentaId === c.id} alMarcar={() => cambiar({ cuentaId: c.id })}>
              {c.nombre}
            </Opcion>
          ))}
        </div>
      </Grupo>

      {trasCuenta}

      {clase === "traspaso" && (
        <Grupo titulo="Hacia" error={errores.cuentaDestinoId}>
          <div className={clases.opciones}>
            {cuentas.filter((c) => c.id !== d.cuentaId).map((c) => (
              <Opcion key={c.id} grupo="destino" marcada={d.cuentaDestinoId === c.id} alMarcar={() => cambiar({ cuentaDestinoId: c.id })}>
                {c.nombre}
              </Opcion>
            ))}
          </div>
        </Grupo>
      )}

      {apartados.length > 0 && (
        <Grupo titulo="Apartado" ayuda="Si es para algo que tienes reservado, o sale de ahí." error={errores.apartadoId}>
          <div className={clases.opciones}>
            <Opcion grupo="apartado" marcada={d.apartadoId === null} alMarcar={() => cambiar({ apartadoId: null })}>
              Libre
            </Opcion>
            {apartados.map((a) => (
              <Opcion key={a.id} grupo="apartado" marcada={d.apartadoId === a.id} alMarcar={() => cambiar({ apartadoId: a.id })}>
                {a.nombre}{variasCuentas && ` (${nombreCuenta(a.cuentaId)})`}
              </Opcion>
            ))}
          </div>
        </Grupo>
      )}

      {clase === "gasto" && (
        <Switch
          size="md"
          label="Es un gasto ajeno"
          description="Lo pagas tú, pero no es tuyo. Se cuenta aparte."
          checked={ajeno}
          onChange={(e) => cambiar({ tipo: e.currentTarget.checked ? "gasto_ajeno" : "gasto_variable", categoriaId: null })}
        />
      )}

      {clase !== "traspaso" && !ajeno && (
        <Grupo titulo="Categoría" error={errores.categoriaId}>
          <div className={clases.categorias}>
            {categorias.map((c) => (
              <Opcion key={c.id} grupo="categoria" marcada={d.categoriaId === c.id} alMarcar={() => elegirCategoria(c.id)}>
                <IconoCategoria icono={c.icono} size={22} />
                {c.nombre}
              </Opcion>
            ))}
            <Opcion grupo="categoria" marcada={d.categoriaId === null} alMarcar={() => elegirCategoria(null)}>
              <IconoCategoria icono={null} size={22} />
              Sin categoría
            </Opcion>
          </div>
          {clase === "gasto" && (
            <Group gap="sm" mt="md">
              <Text size="sm">Cuenta como gasto</Text>
              <SegmentedControl
                value={d.tipo}
                onChange={(v) => cambiar({ tipo: v as TipoMovimiento })}
                aria-label="Clase de gasto"
                data={[
                  { value: "gasto_variable", label: "variable" },
                  { value: "gasto_fijo", label: "fijo" },
                ]}
              />
            </Group>
          )}
        </Grupo>
      )}
    </>
  );
}

export function Grupo({ titulo, ayuda, error, children }: { titulo: string; ayuda?: string; error?: string; children: React.ReactNode }) {
  return (
    <fieldset className={clases.grupo}>
      <legend>{titulo}</legend>
      {ayuda && <Text size="sm" c="dimmed" mt={-6} mb="sm">{ayuda}</Text>}
      {children}
      <MensajeError>{error}</MensajeError>
    </fieldset>
  );
}

/** `nombre` es para las opciones que solo enseñan un icono. */
export function Opcion({ grupo, nombre, marcada, alMarcar, children }: { grupo: string; nombre?: string; marcada: boolean; alMarcar: () => void; children: React.ReactNode }) {
  return (
    <label className={clases.opcion} title={nombre}>
      <input type="radio" name={grupo} aria-label={nombre} checked={marcada} onChange={alMarcar} />
      {children}
    </label>
  );
}

export function MensajeError({ id, centrado, children }: { id?: string; centrado?: boolean; children?: string }) {
  if (!children) return null;
  return <Text id={id} role="alert" size="sm" c="var(--mantine-color-error)" mt="xs" ta={centrado ? "center" : undefined}>{children}</Text>;
}
