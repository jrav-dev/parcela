import { Card, Divider, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Enlace } from "@/components/enlace";
import { MenuCuenta, NuevaCuenta } from "@/components/gestion-cuentas";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getSaldos } from "@/lib/consultas";
import { formatEuros } from "@/lib/dinero";
import { exigirUsuario } from "@/lib/sesion";
import { TIPOS_CUENTA } from "@/lib/tipos-cuenta";

export const metadata: Metadata = { title: "Cuentas" };

export default async function Cuentas() {
  const { id } = await exigirUsuario();
  const saldos = await getSaldos(db, id);
  if (!saldos.length) return <SinDatos hayCuentas={false} />;
  const activas = saldos.filter((c) => c.activa);
  const archivadas = saldos.filter((c) => !c.activa);
  return (
    <Stack gap="xl" maw={760} mx="auto">
      <Group justify="space-between">
        <Title order={1} fz={{ base: 28, sm: 34 }}>Cuentas</Title>
        <NuevaCuenta />
      </Group>
      {activas.length > 0 && (
        <div>
          <Lista cuentas={activas} />
          <Enlace href="/cuentas/todas" size="sm" mt="sm" display="inline-block">Ver el ahorro de todas juntas</Enlace>
        </div>
      )}
      {archivadas.length > 0 && (
        <section>
          <Title order={2} fz="lg" mb="sm">Archivadas</Title>
          <Lista cuentas={archivadas} />
        </section>
      )}
    </Stack>
  );
}

function Lista({ cuentas }: { cuentas: Awaited<ReturnType<typeof getSaldos>> }) {
  return (
    <Card p={0}>
      <ul className="lista">
        {cuentas.map((c, i) => (
          <li key={c.id}>
            {i > 0 && <Divider color="var(--linea)" />}
            <Group wrap="nowrap" gap="sm" pl="lg" pr="xs" py="sm">
              <div style={{ flex: 1, minWidth: 0 }}>
                <Enlace href={`/cuentas/${c.id}`} c="inherit" fw={600} truncate display="block">{c.nombre}</Enlace>
                <Text size="sm" c="dimmed">{TIPOS_CUENTA[c.tipo]}</Text>
              </div>
              <Text fw={650} fz="lg" className="cifra" c={c.saldoCent < 0 ? "red" : undefined}>{formatEuros(c.saldoCent)}</Text>
              <MenuCuenta cuenta={{ id: c.id, nombre: c.nombre, tipo: c.tipo, saldoInicialCent: c.saldoInicialCent, activa: c.activa }} />
            </Group>
          </li>
        ))}
      </ul>
    </Card>
  );
}
