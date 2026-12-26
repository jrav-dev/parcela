import { ColorSwatch, Grid, GridCol, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Banda } from "@/components/banda";
import { Enlace } from "@/components/enlace";
import { MoverDinero, NuevoApartado } from "@/components/gestion-apartados";
import { ProgresoObjetivo } from "@/components/progreso-objetivo";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getApartados, getApartadosCerrados, getSaldos } from "@/lib/consultas";
import { colorApartado } from "@/lib/colores";
import { formatEuros } from "@/lib/dinero";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Apartados" };

export default async function Apartados() {
  const { id } = await exigirUsuario();
  const [saldos, grupos, cerrados] = await Promise.all([getSaldos(db, id), getApartados(db, id), getApartadosCerrados(db, id)]);
  if (!saldos.length) return <SinDatos hayCuentas={false} />;

  const libres = saldos
    .filter((c) => c.activa)
    .map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, libreCent: grupos.find((g) => g.cuenta.id === c.id)?.libreCent ?? c.saldoCent }))
    // Lo normal es apartar en una cuenta de ahorro: se propone primero.
    .sort((a, b) => Number(b.tipo === "ahorro") - Number(a.tipo === "ahorro"));

  return (
    <Stack gap={48}>
      <Group justify="space-between" align="flex-start">
        <div>
          <Title order={1} fz={{ base: 28, sm: 34 }}>Apartados</Title>
          <Text c="dimmed" mt="xs" maw={520}>
            Partes de tus ahorros reservadas para algo. El dinero sigue en tu cuenta: aquí solo sabes para qué es.
          </Text>
        </div>
        {libres.length > 0 && <NuevoApartado cuentas={libres} />}
      </Group>
      {!grupos.length && <Text>Aún no has reservado dinero para nada.</Text>}

      {grupos.map(({ cuenta, apartados, libreCent }) => (
        <Stack key={cuenta.id} component="section" gap="xl" aria-label={cuenta.nombre}>
          <Banda cuentas={[{ ...cuenta, apartados, libreCent }]} leyenda="libre" />
          {libreCent < 0 && (
            <Text c="red">Has reservado {formatEuros(-libreCent)} más de lo que hay en {cuenta.nombre}. Mueve dinero de algún apartado a libre.</Text>
          )}
          <div><MoverDinero cuentaId={cuenta.id} apartados={apartados} libreCent={libreCent} /></div>
          <Grid gap={{ base: 32, md: 56 }}>
            {apartados.map((a) => {
              const color = colorApartado(a.color).fondo;
              return (
                <GridCol key={a.id} span={{ base: 12, md: 6 }}>
                  <Group justify="space-between" align="baseline" wrap="nowrap">
                    <Group gap="sm" wrap="nowrap" miw={0}>
                      <ColorSwatch size={14} radius={4} color={color} withShadow={false} aria-hidden />
                      <Title order={2} fz="xl"><Enlace href={`/apartados/${a.id}`} inherit c="inherit">{a.nombre}</Enlace></Title>
                    </Group>
                    <Text fz="xl" fw={700} className="cifra" c={a.saldoCent < 0 ? "red" : undefined}>{formatEuros(a.saldoCent)}</Text>
                  </Group>
                  {a.objetivoCent && <ProgresoObjetivo nombre={a.nombre} saldoCent={a.saldoCent} objetivoCent={a.objetivoCent} color={color} />}
                </GridCol>
              );
            })}
          </Grid>
        </Stack>
      ))}

      {cerrados.length > 0 && (
        <section>
          <Title order={2} fz="lg" mb="xs">Cerrados</Title>
          <Stack component="ul" className="lista" gap={0}>
            {cerrados.map((a) => (
              <li key={a.id}>
                <Enlace href={`/apartados/${a.id}`} c="dimmed" py={8} display="inline-block">{a.nombre}, de {a.cuenta}</Enlace>
              </li>
            ))}
          </Stack>
        </section>
      )}
    </Stack>
  );
}
