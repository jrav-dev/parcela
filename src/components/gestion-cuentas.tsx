"use client";

import { ActionIcon, Button, Menu, Select, TextInput } from "@mantine/core";
import { IconArchive, IconArchiveOff, IconDots, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { archivarCuenta, borrarCuenta, guardarCuenta } from "@/app/(app)/cuentas/acciones";
import type { TipoCuenta } from "@/db/schema";
import { TIPOS_CUENTA } from "@/lib/tipos-cuenta";
import { useGuardado } from "./usar-guardado";
import { Confirmar, Formulario, Ventana } from "./ventana";

type Cuenta = { id: number; nombre: string; tipo: TipoCuenta; saldoInicialCent: number; activa: boolean };

export function NuevaCuenta({ texto = "Nueva cuenta" }: { texto?: string }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Button leftSection={<IconPlus size={18} aria-hidden />} onClick={() => setAbierta(true)}>{texto}</Button>
      <Ventana abierta={abierta} cerrar={() => setAbierta(false)} titulo="Nueva cuenta">
        <FormularioCuenta cuenta={null} alTerminar={() => setAbierta(false)} />
      </Ventana>
    </>
  );
}

export function MenuCuenta({ cuenta }: { cuenta: Cuenta }) {
  const [ventana, setVentana] = useState<"editar" | "archivar" | "borrar" | null>(null);
  const { enviando, guardar } = useGuardado();
  const cerrar = () => setVentana(null);
  return (
    <>
      <Menu position="bottom-end">
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" size={44} loading={enviando} aria-label={`Opciones de ${cuenta.nombre}`}>
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPencil size={16} />} onClick={() => setVentana("editar")}>Editar</Menu.Item>
          {cuenta.activa ? (
            <Menu.Item leftSection={<IconArchive size={16} />} onClick={() => setVentana("archivar")}>Archivar</Menu.Item>
          ) : (
            <Menu.Item leftSection={<IconArchiveOff size={16} />} onClick={() => guardar(() => archivarCuenta(cuenta.id, false), "Cuenta recuperada")}>
              Recuperar
            </Menu.Item>
          )}
          <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => setVentana("borrar")}>Borrar</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Ventana abierta={ventana === "editar"} cerrar={cerrar} titulo="Editar cuenta">
        <FormularioCuenta cuenta={cuenta} alTerminar={cerrar} />
      </Ventana>
      <Ventana abierta={ventana === "archivar"} cerrar={cerrar} titulo={`¿Archivar ${cuenta.nombre}?`}>
        <Confirmar
          texto="Dejará de salir al apuntar. Lo que se repita en ella queda en pausa. Conservas sus movimientos y puedes recuperarla cuando quieras."
          boton="Archivar"
          aviso="Cuenta archivada"
          accion={() => archivarCuenta(cuenta.id, true)}
          alTerminar={cerrar}
          cancelar={cerrar}
        />
      </Ventana>
      <Ventana abierta={ventana === "borrar"} cerrar={cerrar} titulo={`¿Borrar ${cuenta.nombre}?`}>
        <Confirmar
          texto="Solo se puede si no tiene movimientos ni apartados. No se puede deshacer."
          boton="Borrar"
          peligro
          aviso="Cuenta borrada"
          accion={() => borrarCuenta(cuenta.id)}
          alTerminar={cerrar}
          cancelar={cerrar}
        />
      </Ventana>
    </>
  );
}

function FormularioCuenta({ cuenta, alTerminar }: { cuenta: Cuenta | null; alTerminar: () => void }) {
  const { errores, enviando, guardar } = useGuardado();
  const [d, setD] = useState({
    nombre: cuenta?.nombre ?? "",
    tipo: cuenta?.tipo ?? ("corriente" as TipoCuenta),
    saldoInicial: cuenta?.saldoInicialCent ? (cuenta.saldoInicialCent / 100).toFixed(2).replace(".", ",") : "",
  });
  return (
    <Formulario
      alEnviar={() => guardar(() => guardarCuenta(cuenta?.id ?? null, d), cuenta ? "Cambios guardados" : "Cuenta creada", alTerminar)}
      enviando={enviando}
      boton={cuenta ? "Guardar cambios" : "Crear cuenta"}
      error={errores.general}
    >
      <TextInput
        size="md" label="Nombre" placeholder="Banco, efectivo, hucha…" maxLength={40} data-autofocus
        value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} error={errores.nombre}
      />
      <Select
        size="md" label="Tipo" allowDeselect={false} error={errores.tipo}
        data={Object.entries(TIPOS_CUENTA).map(([value, label]) => ({ value, label }))}
        value={d.tipo} onChange={(tipo) => tipo && setD({ ...d, tipo: tipo as TipoCuenta })}
      />
      <TextInput
        size="md" label="Saldo inicial" description="Lo que había antes del primer movimiento que apuntes." placeholder="0,00"
        rightSection="€" maxLength={15}
        value={d.saldoInicial} onChange={(e) => setD({ ...d, saldoInicial: e.target.value })} error={errores.saldoInicial}
      />
    </Formulario>
  );
}
