import { Box, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { FormularioMovimiento } from "@/components/formulario-movimiento";
import { db } from "@/db";
import { getMovimientos, getOpciones } from "@/lib/consultas";
import { hoy } from "@/lib/fechas";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Nuevo movimiento" };

export default async function NuevoMovimiento() {
  const { id } = await exigirUsuario();
  const [opciones, [ultimoGasto]] = await Promise.all([
    getOpciones(db, id),
    getMovimientos(db, id, { clase: "gasto", limite: 1 }),
  ]);
  const fecha = hoy();
  const cuentas = opciones.cuentas.filter((c) => c.activa);
  const habitual = cuentas.find((c) => c.id === ultimoGasto?.cuentaId) ?? cuentas[0];
  return (
    <Box maw={680} mx="auto">
      <Title order={1} fz={{ base: 28, sm: 34 }} mb="xl">Nuevo movimiento</Title>
      {cuentas.length ? (
        <FormularioMovimiento
          id={null}
          opciones={opciones}
          inicial={{
            tipo: "gasto_variable",
            importe: "",
            fecha,
            periodo: fecha.slice(0, 7),
            cuentaId: habitual.id,
            cuentaDestinoId: null,
            categoriaId: null,
            apartadoId: null,
            descripcion: "",
          }}
        />
      ) : (
        <Text c="dimmed">Necesitas tener al menos una cuenta para apuntar movimientos.</Text>
      )}
    </Box>
  );
}
