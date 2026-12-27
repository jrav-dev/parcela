"use client";

import { Alert, Button, Group, Modal, Stack, Switch, Text, TextInput } from "@mantine/core";
import { DateInput, DatesProvider, MonthPickerInput } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import "dayjs/locale/es";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { borrar, guardar } from "@/app/(app)/movimientos/acciones";
import type { Opciones } from "@/lib/consultas";
import { formatEuros, parseImporte } from "@/lib/dinero";
import { mesLargo } from "@/lib/fechas";
import type { DatosMovimiento, Errores } from "@/lib/movimientos";
import { redondeoDe } from "@/lib/redondeo";
import { CamposMovimiento, encajar } from "./campos-movimiento";
import clases from "./formulario.module.css";

type Props = {
  id: number | null;
  inicial: DatosMovimiento;
  opciones: Opciones;
  /** Cuenta a la que ya va el redondeo de este gasto, si lo tiene. */
  redondeoDestinoId?: number | null;
};

export function FormularioMovimiento({ id, inicial, opciones, redondeoDestinoId = null }: Props) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [errores, setErrores] = useState<Errores>({});
  const [otroMes, setOtroMes] = useState(inicial.periodo !== inicial.fecha.slice(0, 7));
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, enviar] = useTransition();
  const importe = useRef<HTMLInputElement>(null);

  const cuentaDe = (cuentaId: number | null | undefined) => opciones.cuentas.find((c) => c.id === cuentaId);
  const redondeaA = d.tipo.startsWith("gasto")
    ? cuentaDe((d.cuentaId === inicial.cuentaId && redondeoDestinoId) || cuentaDe(d.cuentaId)?.redondeoDestinoId)
    : undefined;
  const importeCent = parseImporte(d.importe);

  function cambiar(cambio: Partial<DatosMovimiento>) {
    setD((antes) => {
      const n = { ...antes, ...cambio };
      if (cambio.fecha && !otroMes) n.periodo = cambio.fecha.slice(0, 7);
      return encajar(n, inicial, opciones);
    });
    setErrores((antes) => {
      const n = { ...antes, general: undefined };
      for (const campo of Object.keys(cambio)) delete n[campo as keyof Errores];
      return n;
    });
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
        setD({ ...d, importe: "", descripcion: "", categoriaId: null, apartadoId: null, redondear: true });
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

          <CamposMovimiento
            d={d}
            inicial={inicial}
            opciones={opciones}
            errores={errores}
            cambiar={cambiar}
            importe={importe}
            enfocar={id === null}
            trasCuenta={redondeaA && (
              <Switch
                size="md"
                label={importeCent ? `Redondeo de ${formatEuros(redondeoDe(importeCent))} a ${redondeaA.nombre}` : `Redondeo a ${redondeaA.nombre}`}
                description="Se apunta como traspaso. Quítalo si el banco no ha redondeado este gasto."
                checked={d.redondear ?? false}
                onChange={(e) => cambiar({ redondear: e.currentTarget.checked })}
              />
            )}
          />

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
        <Text mb="lg">Desaparecerá de {mesLargo(inicial.periodo).toLowerCase()} y se recalculará el saldo.{redondeoDestinoId ? " Su redondeo se borrará con él." : ""} No se puede deshacer.</Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setConfirmando(false)} disabled={enviando}>Cancelar</Button>
          <Button color="red" onClick={alBorrar} loading={enviando}>Borrar</Button>
        </Group>
      </Modal>
    </DatesProvider>
  );
}
