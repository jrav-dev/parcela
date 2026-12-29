"use client";

import { Alert, Button, Group, Modal, Stack, Text } from "@mantine/core";
import type { ResultadoCuenta } from "@/lib/cuentas";
import { useGuardado } from "./usar-guardado";

/** Ventana con un formulario. El contenido se monta al abrir, así siempre empieza limpio. */
export function Ventana({ abierta, cerrar, titulo, children }: { abierta: boolean; cerrar: () => void; titulo: string; children: React.ReactNode }) {
  return (
    <Modal opened={abierta} onClose={cerrar} title={<Text fw={700} fz="lg">{titulo}</Text>} centered>
      {children}
    </Modal>
  );
}

type FormularioProps = { alEnviar: () => void; enviando: boolean; boton: string; peligro?: boolean; error?: string; children: React.ReactNode };

export function Formulario({ alEnviar, enviando, boton, peligro, error, children }: FormularioProps) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        alEnviar();
      }}
    >
      <Stack gap="md">
        {error && <Alert color="red" role="alert">{error}</Alert>}
        {children}
        <Button type="submit" size="md" color={peligro ? "red" : undefined} loading={enviando} mt="xs">{boton}</Button>
      </Stack>
    </form>
  );
}

type ConfirmarProps = {
  texto: string;
  boton: string;
  peligro?: boolean;
  aviso: string;
  accion: () => Promise<ResultadoCuenta>;
  alTerminar: () => void;
  cancelar: () => void;
};

export function Confirmar({ texto, boton, peligro, aviso, accion, alTerminar, cancelar }: ConfirmarProps) {
  const { errores, enviando, guardar } = useGuardado();
  return (
    <Stack>
      {errores.general ? <Alert color="red" role="alert">{errores.general}</Alert> : <Text>{texto}</Text>}
      <Group justify="flex-end">
        <Button variant="default" onClick={cancelar} disabled={enviando}>{errores.general ? "Entendido" : "Cancelar"}</Button>
        {!errores.general && (
          <Button color={peligro ? "red" : undefined} loading={enviando} onClick={() => guardar(accion, aviso, alTerminar)}>{boton}</Button>
        )}
      </Group>
    </Stack>
  );
}
