import { Stack, Text, Title } from "@mantine/core";
import { EnlaceBoton } from "./enlace-boton";
import { NuevaCuenta } from "./gestion-cuentas";

/** Primeros pasos: antes de apuntar nada hace falta una cuenta. */
export function SinDatos({ hayCuentas }: { hayCuentas: boolean }) {
  return (
    <Stack align="flex-start" maw={520} py={{ base: "md", sm: 48 }}>
      <Title order={1} fz={{ base: 28, sm: 34 }}>{hayCuentas ? "Apunta tu primer movimiento" : "Empieza por tus cuentas"}</Title>
      <Text c="dimmed" mb="sm">
        {hayCuentas
          ? "En cuanto apuntes un gasto o un ingreso, aquí verás cómo va el mes. Si tienes más cuentas, añádelas antes."
          : "Crea una por cada sitio donde tengas dinero, con lo que hay ahora mismo: el banco, la hucha, el efectivo."}
      </Text>
      {hayCuentas ? <EnlaceBoton href="/movimientos/nuevo" size="md">Apuntar</EnlaceBoton> : <NuevaCuenta texto="Crear mi primera cuenta" />}
    </Stack>
  );
}
