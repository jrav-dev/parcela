"use client";

import { Alert, Button, Group, Modal, SegmentedControl, Stack, Switch, Text, TextInput } from "@mantine/core";
import { DateInput, DatesProvider, MonthPickerInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import "dayjs/locale/es";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { borrar, guardar } from "@/app/(app)/movimientos/acciones";
import type { TipoMovimiento } from "@/db/schema";
import type { Opciones } from "@/lib/consultas";
import { mesLargo } from "@/lib/fechas";
import type { DatosMovimiento, Errores } from "@/lib/movimientos";
import clases from "./formulario.module.css";
import { IconoCategoria } from "./icono-categoria";

type Clase = "gasto" | "ingreso" | "traspaso";
const claseDe = (t: TipoMovimiento): Clase => (t === "ingreso" || t === "traspaso" ? t : "gasto");

type Props = { id: number | null; inicial: DatosMovimiento; opciones: Opciones };

export function FormularioMovimiento({ id, inicial, opciones }: Props) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [errores, setErrores] = useState<Errores>({});
  const [otroMes, setOtroMes] = useState(inicial.periodo !== inicial.fecha.slice(0, 7));
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, enviar] = useTransition();
  const importe = useRef<HTMLInputElement>(null);

  const clase = claseDe(d.tipo);
  const ajeno = d.tipo === "gasto_ajeno";

  // Se ofrecen las cuentas y apartados en uso, y también los que ya tenía el movimiento.
  const cuentas = opciones.cuentas.filter((c) => c.activa || c.id === inicial.cuentaId || c.id === inicial.cuentaDestinoId);
  const apartadosDe = (datos: DatosMovimiento) =>
    opciones.apartados.filter(
      (a) =>
        (!a.cerrado || a.id === inicial.apartadoId) &&
        (a.cuentaId === datos.cuentaId || (datos.tipo === "traspaso" && a.cuentaId === datos.cuentaDestinoId)),
    );
  const apartados = apartadosDe(d);
  const nombreCuenta = (cuentaId: number) => opciones.cuentas.find((c) => c.id === cuentaId)?.nombre;
  const variasCuentas = new Set(apartados.map((a) => a.cuentaId)).size > 1;

  function cambiar(cambio: Partial<DatosMovimiento>) {
    setD((antes) => {
      const n = { ...antes, ...cambio };
      if (cambio.fecha && !otroMes) n.periodo = cambio.fecha.slice(0, 7);
      if (n.cuentaDestinoId === n.cuentaId) n.cuentaDestinoId = null;
      if (n.apartadoId && !apartadosDe(n).some((a) => a.id === n.apartadoId)) n.apartadoId = null;
      return n;
    });
    setErrores((antes) => {
      const n = { ...antes, general: undefined };
      for (const campo of Object.keys(cambio)) delete n[campo as keyof Errores];
      return n;
    });
  }

  function cambiarClase(nueva: Clase) {
    if (nueva === clase) return;
    cambiar({ tipo: nueva === "gasto" ? "gasto_variable" : nueva, categoriaId: null, cuentaDestinoId: null, apartadoId: null });
  }

  function elegirCategoria(categoriaId: number | null) {
    const c = opciones.categorias.find((x) => x.id === categoriaId);
    const cambio: Partial<DatosMovimiento> = { categoriaId };
    if (c && c.grupo !== "ingreso") cambio.tipo = c.grupo;
    // Los intereses tienen su propio apartado, si la cuenta lo tiene.
    if (c?.icono === "intereses" && !d.apartadoId) {
      cambio.apartadoId = apartados.find((a) => a.recibeIntereses && !a.cerrado)?.id ?? null;
    }
    cambiar(cambio);
  }

  function alGuardar(seguir: boolean) {
    enviar(async () => {
      const r = await guardar(id, d).catch(() => null);
      if (!r) {
        setErrores({ general: "No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo." });
        return;
      }
      if (!r.ok) {
        setErrores(r.errores);
        if (r.errores.importe) importe.current?.focus();
        return;
      }
      notifications.show({ message: id ? "Cambios guardados" : "Movimiento guardado", color: "petroleo" });
      if (seguir) {
        setD({ ...d, importe: "", descripcion: "", categoriaId: null, apartadoId: null });
        setErrores({});
        importe.current?.focus();
      } else {
        router.push(`/movimientos?mes=${r.periodo}`);
      }
    });
  }

  function alBorrar() {
    enviar(async () => {
      try {
        const periodo = await borrar(id!);
        notifications.show({ message: "Movimiento borrado", color: "petroleo" });
        router.push(periodo ? `/movimientos?mes=${periodo}` : "/movimientos");
      } catch {
        setConfirmando(false);
        setErrores({ general: "No se ha podido borrar. Comprueba la conexión y vuelve a intentarlo." });
      }
    });
  }

  // Primero las variables, que son las que más se apuntan a mano.
  const categorias = opciones.categorias
    .filter((c) => (c.grupo === "ingreso") === (clase === "ingreso"))
    .sort((a, b) => Number(a.grupo === "gasto_fijo") - Number(b.grupo === "gasto_fijo"));
  const signo = clase === "ingreso" ? "+" : clase === "gasto" ? "−" : null;

  return (
    <DatesProvider settings={{ locale: "es", firstDayOfWeek: 1 }}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          alGuardar((e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "seguir");
        }}
      >
        <Stack gap={36}>
          {errores.general && <Alert color="red" role="alert">{errores.general}</Alert>}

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
                  autoFocus={id === null}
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

          <Stack gap="md">
            <Group align="flex-start" grow preventGrowOverflow={false}>
              <DateInput
                size="md"
                label="Fecha"
                valueFormat="D [de] MMMM [de] YYYY"
                value={d.fecha || null}
                onChange={(fecha) => cambiar({ fecha: fecha ?? "" })}
                error={errores.fecha}
                miw={220}
              />
              {otroMes && (
                <MonthPickerInput
                  size="md"
                  label="Cuenta en el mes de"
                  valueFormat="MMMM [de] YYYY"
                  value={d.periodo ? `${d.periodo}-01` : null}
                  onChange={(mes) => cambiar({ periodo: mes?.slice(0, 7) ?? "" })}
                  error={errores.periodo}
                  miw={220}
                />
              )}
            </Group>
            <Switch
              label="Que cuente en otro mes"
              description="Por ejemplo, la nómina que llega el 30 y es para el mes siguiente."
              checked={otroMes}
              onChange={(e) => {
                setOtroMes(e.currentTarget.checked);
                if (!e.currentTarget.checked) cambiar({ periodo: d.fecha.slice(0, 7) });
              }}
            />
          </Stack>

          <TextInput
            size="md"
            label="Descripción"
            placeholder="Cena con amigos"
            maxLength={120}
            value={d.descripcion}
            onChange={(e) => cambiar({ descripcion: e.target.value })}
            error={errores.descripcion}
          />
        </Stack>

        <div className={clases.acciones} style={{ marginTop: 32 }}>
          <Button type="submit" size="md" loading={enviando && !confirmando}>
            {id ? "Guardar cambios" : "Guardar"}
          </Button>
          {id === null ? (
            <Button type="submit" value="seguir" size="md" variant="default" disabled={enviando}>
              Guardar y otro
            </Button>
          ) : (
            <Button size="md" variant="subtle" color="red" onClick={() => setConfirmando(true)} disabled={enviando}>
              Borrar
            </Button>
          )}
        </div>
      </form>

      <Modal opened={confirmando} onClose={() => setConfirmando(false)} title="¿Borrar este movimiento?" centered>
        <Text mb="lg">Desaparecerá de {mesLargo(inicial.periodo).toLowerCase()} y se recalculará el saldo. No se puede deshacer.</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmando(false)} disabled={enviando}>Cancelar</Button>
          <Button color="red" onClick={alBorrar} loading={enviando}>Borrar</Button>
        </Group>
      </Modal>
    </DatesProvider>
  );
}

function Grupo({ titulo, ayuda, error, children }: { titulo: string; ayuda?: string; error?: string; children: React.ReactNode }) {
  return (
    <fieldset className={clases.grupo}>
      <legend>{titulo}</legend>
      {ayuda && <Text size="sm" c="dimmed" mt={-6} mb="sm">{ayuda}</Text>}
      {children}
      <MensajeError>{error}</MensajeError>
    </fieldset>
  );
}

function Opcion({ grupo, marcada, alMarcar, children }: { grupo: string; marcada: boolean; alMarcar: () => void; children: React.ReactNode }) {
  return (
    <label className={clases.opcion}>
      <input type="radio" name={grupo} checked={marcada} onChange={alMarcar} />
      {children}
    </label>
  );
}

function MensajeError({ id, centrado, children }: { id?: string; centrado?: boolean; children?: string }) {
  if (!children) return null;
  return <Text id={id} role="alert" size="sm" c="var(--mantine-color-error)" mt="xs" ta={centrado ? "center" : undefined}>{children}</Text>;
}
