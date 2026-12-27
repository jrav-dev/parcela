"use client";

import { Alert, Button, Checkbox, Group, SegmentedControl, Stack, Text, TextInput } from "@mantine/core";
import { DateInput, DatesProvider } from "@mantine/dates";
import { notifications } from "@mantine/notifications";
import "dayjs/locale/es";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { guardarRepetido } from "@/app/(app)/repetidos/acciones";
import type { Opciones } from "@/lib/consultas";
import { mesNombre } from "@/lib/fechas";
import type { DatosRepetido, ErroresRepetido } from "@/lib/repetidos";
import { CamposMovimiento, encajar, Grupo } from "./campos-movimiento";
import clases from "./formulario.module.css";

type Props = { id: number | null; inicial: DatosRepetido; opciones: Opciones; hoy: string };

export function FormularioRepetido({ id, inicial, opciones, hoy }: Props) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [errores, setErrores] = useState<ErroresRepetido>({});
  const [enviando, enviar] = useTransition();
  const importe = useRef<HTMLInputElement>(null);

  function cambiar(cambio: Partial<DatosRepetido>) {
    setD((antes) => encajar({ ...antes, ...cambio }, inicial, opciones));
    setErrores((antes) => {
      const n = { ...antes, general: undefined };
      for (const campo of Object.keys(cambio)) delete n[campo as keyof ErroresRepetido];
      return n;
    });
  }

  function alGuardar() {
    enviar(async () => {
      const r = await guardarRepetido(id, d).catch(() => null);
      if (!r) return setErrores({ general: "No se ha podido guardar. Comprueba la conexión y vuelve a intentarlo." });
      if (!r.ok) {
        setErrores(r.errores);
        if (r.errores.importe) importe.current?.focus();
        return;
      }
      notifications.show({ message: id ? "Cambios guardados" : "Se repetirá a partir de ahora", color: "petroleo" });
      router.push("/repetidos");
    });
  }

  const dia = Number(d.proxima.slice(8));
  const cuando = d.proxima && (d.frecuencia === "mensual" ? `Cada mes, el día ${dia}.` : `Cada año, el ${dia} de ${mesNombre(d.proxima)}.`);

  return (
    <DatesProvider settings={{ locale: "es", firstDayOfWeek: 1 }}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          alGuardar();
        }}
      >
        <Stack gap={36}>
          {errores.general && <Alert color="red" role="alert">{errores.general}</Alert>}
          <CamposMovimiento d={d} inicial={inicial} opciones={opciones} errores={errores} cambiar={cambiar} importe={importe} enfocar={false} />

          <TextInput
            size="md"
            label="Descripción"
            placeholder="Alquiler, gimnasio, seguro del coche…"
            maxLength={120}
            value={d.descripcion}
            onChange={(e) => cambiar({ descripcion: e.target.value })}
            error={errores.descripcion}
          />

          <Grupo titulo="Cada cuánto" error={errores.frecuencia}>
            <Stack gap="md">
              <SegmentedControl
                size="md"
                maw={280}
                value={d.frecuencia}
                onChange={(v) => cambiar({ frecuencia: v as DatosRepetido["frecuencia"] })}
                aria-label="Cada cuánto"
                data={[
                  { value: "mensual", label: "Cada mes" },
                  { value: "anual", label: "Cada año" },
                ]}
              />
              <DateInput
                size="md"
                label="Próxima vez"
                description={[cuando, dia > 28 && "Si el mes es más corto, el último día.", d.proxima && d.proxima <= hoy && "Ya ha llegado: contará desde esa fecha."].filter(Boolean).join(" ")}
                valueFormat="D [de] MMMM [de] YYYY"
                value={d.proxima || null}
                onChange={(proxima) => cambiar({ proxima: proxima ?? "" })}
                error={errores.proxima}
                maw={340}
              />
              <Checkbox
                label="Cuenta en el mes siguiente"
                description="Como la nómina que llega el 30 y es para el mes que empieza."
                checked={d.cuentaMesSiguiente}
                onChange={(e) => cambiar({ cuentaMesSiguiente: e.currentTarget.checked })}
              />
            </Stack>
          </Grupo>

          <Grupo titulo="Cuando llegue el día">
            <Stack gap="sm">
              <Modo marcado={d.automatico} alMarcar={() => cambiar({ automatico: true })} titulo="Apuntarlo solo">
                Para lo que siempre cuesta lo mismo.
              </Modo>
              <Modo marcado={!d.automatico} alMarcar={() => cambiar({ automatico: false })} titulo="Preguntarme antes">
                Sale en el panel con el último importe, y lo cambias si hace falta.
              </Modo>
            </Stack>
          </Grupo>
        </Stack>

        <div className={clases.acciones} style={{ marginTop: 32 }}>
          <Button type="submit" size="md" loading={enviando}>{id ? "Guardar cambios" : "Guardar"}</Button>
          <Button size="md" variant="default" onClick={() => router.push("/repetidos")} disabled={enviando}>Cancelar</Button>
        </div>
      </form>
    </DatesProvider>
  );
}

function Modo({ marcado, alMarcar, titulo, children }: { marcado: boolean; alMarcar: () => void; titulo: string; children: string }) {
  return (
    <label className={clases.opcion}>
      <input type="radio" name="modo" checked={marcado} onChange={alMarcar} />
      <Group gap={0} display="block">
        <Text inherit>{titulo}</Text>
        <Text size="sm" c="dimmed" fw={400}>{children}</Text>
      </Group>
    </label>
  );
}
