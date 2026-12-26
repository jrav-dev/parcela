"use client";

import { Button, Group, Select, Switch, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconArrowsExchange, IconPlus } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { borrarApartado, cerrarApartado, guardarApartado, moverDinero, reabrirApartado } from "@/app/(app)/cuentas/acciones";
import { formatEuros } from "@/lib/dinero";
import { useGuardado } from "./usar-guardado";
import { Confirmar, Formulario, Ventana } from "./ventana";

type CuentaLibre = { id: number; nombre: string; libreCent: number };
type Apartado = { id: number; cuentaId: number; nombre: string; objetivoCent: number | null; recibeIntereses: boolean };

export function NuevoApartado({ cuentas }: { cuentas: CuentaLibre[] }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Button leftSection={<IconPlus size={18} aria-hidden />} onClick={() => setAbierta(true)}>Nuevo apartado</Button>
      <Ventana abierta={abierta} cerrar={() => setAbierta(false)} titulo="Nuevo apartado">
        <FormularioApartado apartado={null} cuentas={cuentas} alTerminar={() => setAbierta(false)} />
      </Ventana>
    </>
  );
}

function FormularioApartado({ apartado, cuentas, alTerminar }: { apartado: Apartado | null; cuentas: CuentaLibre[]; alTerminar: () => void }) {
  const { errores, enviando, guardar } = useGuardado();
  const [d, setD] = useState({
    nombre: apartado?.nombre ?? "",
    cuentaId: apartado?.cuentaId ?? cuentas[0].id,
    objetivo: apartado?.objetivoCent ? (apartado.objetivoCent / 100).toFixed(2).replace(".", ",") : "",
    recibeIntereses: apartado?.recibeIntereses ?? false,
    inicial: "",
  });
  const cuenta = cuentas.find((c) => c.id === d.cuentaId);
  return (
    <Formulario
      alEnviar={() => guardar(() => guardarApartado(apartado?.id ?? null, d), apartado ? "Cambios guardados" : "Apartado creado", alTerminar)}
      enviando={enviando}
      boton={apartado ? "Guardar cambios" : "Crear apartado"}
      error={errores.general}
    >
      <TextInput
        size="md" label="¿Para qué es?" placeholder="Viaje, coche, imprevistos…" maxLength={40} data-autofocus
        value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} error={errores.nombre}
      />
      {!apartado && (
        <Select
          size="md" label="¿En qué cuenta está el dinero?" allowDeselect={false} error={errores.cuentaId}
          data={cuentas.map((c) => ({ value: String(c.id), label: c.nombre }))}
          value={String(d.cuentaId)} onChange={(v) => v && setD({ ...d, cuentaId: Number(v) })}
        />
      )}
      <TextInput
        size="md" label="Objetivo" description="Opcional. Cuánto quieres llegar a juntar." placeholder="1.500,00" inputMode="decimal"
        rightSection="€" maxLength={15}
        value={d.objetivo} onChange={(e) => setD({ ...d, objetivo: e.target.value })} error={errores.objetivo}
      />
      {!apartado && (
        <TextInput
          size="md" label="Reservar ya" placeholder="0,00" inputMode="decimal" rightSection="€" maxLength={15}
          description={`Opcional. Tienes ${formatEuros(cuenta?.libreCent ?? 0)} libres en ${cuenta?.nombre}.`}
          value={d.inicial} onChange={(e) => setD({ ...d, inicial: e.target.value })} error={errores.inicial}
        />
      )}
      <Switch
        label="Guardar aquí los intereses" description="Al apuntar intereses en esta cuenta, se propondrá este apartado."
        checked={d.recibeIntereses} onChange={(e) => setD({ ...d, recibeIntereses: e.currentTarget.checked })}
      />
    </Formulario>
  );
}

type Parte = { id: number; nombre: string; saldoCent: number };
type MoverProps = { cuentaId: number; apartados: Parte[]; libreCent: number; desde?: number };

const LIBRE = "libre";
const clave = (id: number | null) => (id === null ? LIBRE : String(id));

export function MoverDinero(props: MoverProps) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Button variant="default" leftSection={<IconArrowsExchange size={18} aria-hidden />} onClick={() => setAbierta(true)}>Mover dinero</Button>
      <Ventana abierta={abierta} cerrar={() => setAbierta(false)} titulo="Mover dinero">
        <FormularioMover {...props} alTerminar={() => setAbierta(false)} />
      </Ventana>
    </>
  );
}

function FormularioMover({ cuentaId, apartados, libreCent, desde, alTerminar }: MoverProps & { alTerminar: () => void }) {
  const { errores, enviando, guardar } = useGuardado();
  const partes = [{ id: null as number | null, nombre: "Libre", saldoCent: libreCent }, ...apartados];
  const [d, setD] = useState({ origenId: null as number | null, destinoId: desde ?? apartados[0].id as number | null, importe: "" });
  const origen = partes.find((p) => p.id === d.origenId)!;
  const opciones = (menos?: number | null) =>
    partes.filter((p) => p.id !== menos).map((p) => ({ value: clave(p.id), label: `${p.nombre} (${formatEuros(p.saldoCent)})` }));
  const leer = (v: string) => (v === LIBRE ? null : Number(v));
  return (
    <Formulario
      alEnviar={() => guardar(() => moverDinero({ cuentaId, ...d }), "Dinero movido", alTerminar)}
      enviando={enviando}
      boton="Mover"
      error={errores.general}
    >
      <Text size="sm" c="dimmed">Cambia para qué es el dinero. En el banco no se mueve nada.</Text>
      <Select
        size="md" label="Desde" allowDeselect={false} data={opciones()} value={clave(d.origenId)} error={errores.origenId}
        onChange={(v) => {
          if (!v) return;
          const origenId = leer(v);
          // Si se elige como origen el que era destino, se intercambian.
          setD({ ...d, origenId, destinoId: origenId === d.destinoId ? d.origenId : d.destinoId });
        }}
      />
      <Select
        size="md" label="Hacia" allowDeselect={false} data={opciones(d.origenId)} value={clave(d.destinoId)} error={errores.destinoId}
        onChange={(v) => v && setD({ ...d, destinoId: leer(v) })}
      />
      <div>
        <TextInput
          size="md" label="Importe" placeholder="0,00" inputMode="decimal" rightSection="€" maxLength={15}
          value={d.importe} onChange={(e) => setD({ ...d, importe: e.target.value })} error={errores.importe}
        />
        {origen.saldoCent > 0 && (
          <UnstyledButton
            type="button" c="var(--mantine-color-anchor)" fz="sm" py={6}
            onClick={() => setD({ ...d, importe: (origen.saldoCent / 100).toFixed(2).replace(".", ",") })}
          >
            Todo: {formatEuros(origen.saldoCent)}
          </UnstyledButton>
        )}
      </div>
    </Formulario>
  );
}

export function AccionesApartado({ apartado, saldoCent, tieneMovimientos }: { apartado: Apartado & { cerrado: boolean }; saldoCent: number; tieneMovimientos: boolean }) {
  const router = useRouter();
  const [ventana, setVentana] = useState<"editar" | "cerrar" | "borrar" | null>(null);
  const { enviando, guardar } = useGuardado();
  const cerrar = () => setVentana(null);
  const texto =
    saldoCent > 0 ? `Los ${formatEuros(saldoCent)} que quedan vuelven a estar libres.`
    : saldoCent < 0 ? `Has gastado ${formatEuros(-saldoCent)} de más, que saldrán de lo libre.`
    : "Ya no le queda dinero.";
  return (
    <Group gap="xs">
      <Button variant="default" onClick={() => setVentana("editar")}>Editar</Button>
      {apartado.cerrado ? (
        <Button variant="default" loading={enviando} onClick={() => guardar(() => reabrirApartado(apartado.id), "Apartado reabierto")}>Reabrir</Button>
      ) : (
        <Button variant="default" onClick={() => setVentana("cerrar")}>Cerrar</Button>
      )}
      {!tieneMovimientos && <Button variant="subtle" color="red" onClick={() => setVentana("borrar")}>Borrar</Button>}

      <Ventana abierta={ventana === "editar"} cerrar={cerrar} titulo="Editar apartado">
        <FormularioApartado apartado={apartado} cuentas={[]} alTerminar={cerrar} />
      </Ventana>
      <Ventana abierta={ventana === "cerrar"} cerrar={cerrar} titulo={`¿Cerrar ${apartado.nombre}?`}>
        <Confirmar
          texto={`${texto} Su historial se conserva y puedes reabrirlo.`} boton="Cerrar apartado" aviso="Apartado cerrado"
          accion={() => cerrarApartado(apartado.id)} alTerminar={cerrar} cancelar={cerrar}
        />
      </Ventana>
      <Ventana abierta={ventana === "borrar"} cerrar={cerrar} titulo={`¿Borrar ${apartado.nombre}?`}>
        <Confirmar
          texto="Lo que tenga reservado vuelve a estar libre. No se puede deshacer." boton="Borrar" peligro aviso="Apartado borrado"
          accion={() => borrarApartado(apartado.id)} alTerminar={() => router.push("/apartados")} cancelar={cerrar}
        />
      </Ventana>
    </Group>
  );
}
