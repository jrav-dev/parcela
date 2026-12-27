import { Card, Divider, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Enlace } from "@/components/enlace";
import { EnlaceBoton } from "@/components/enlace-boton";
import { MenuRepetido, Pendiente, Sugerencias } from "@/components/gestion-repetidos";
import { IconoCategoria } from "@/components/icono-categoria";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getSaldos } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto, hoy as hoyEnEspana, mesNombre } from "@/lib/fechas";
import { getRepetidos, getSugerencias, ponerAlDia, type Repetido } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Repetidos" };

export default async function Repetidos() {
  const { id } = await exigirUsuario();
  const hoy = hoyEnEspana();
  await ponerAlDia(db, id, hoy);
  const [saldos, todos, sugerencias] = await Promise.all([getSaldos(db, id), getRepetidos(db, id, hoy), getSugerencias(db, id, hoy)]);
  if (!saldos.some((c) => c.activa)) return <SinDatos hayCuentas={false} />;

  const enMarcha = todos.filter((r) => !r.pausado);
  const pausados = todos.filter((r) => r.pausado);
  const pendientes = enMarcha.flatMap((r) => r.pendientes.map((fecha) => ({ r, fecha })));
  const gasto = (frecuencia: Repetido["frecuencia"]) =>
    enMarcha
      .filter((r) => r.frecuencia === frecuencia && r.tipo !== "ingreso" && r.tipo !== "traspaso")
      .reduce((s, r) => s + r.importeCent, 0);
  const [alMes, alAnio] = [gasto("mensual"), gasto("anual")];

  return (
    <Stack gap={48} maw={760} mx="auto">
      <Group justify="space-between" align="flex-start">
        <div style={{ flex: "1 1 280px" }}>
          <Title order={1} fz={{ base: 28, sm: 34 }}>Repetidos</Title>
          <Text c="dimmed" mt="xs" maw={480}>
            {alMes || alAnio
              ? `Se te van ${[alMes && `${formatEuros(alMes)} al mes`, alAnio && `${formatEuros(alAnio)} al año`].filter(Boolean).join(" y ")} en gastos que se repiten.`
              : "Lo que pagas o cobras cada mes. Lo dices una vez y no vuelves a apuntarlo."}
          </Text>
        </div>
        <EnlaceBoton href="/repetidos/nuevo" size="md">Nuevo repetido</EnlaceBoton>
      </Group>

      {pendientes.length > 0 && (
        <section>
          <Title order={2} fz="xl" mb="md">Por confirmar</Title>
          <Card p={0}>
            <ul className="lista">
              {pendientes.map(({ r, fecha }, i) => (
                <li key={`${r.id}-${fecha}`}>
                  {i > 0 && <Divider color="var(--linea)" />}
                  <Pendiente r={r} fecha={fecha} llegado />
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {sugerencias.length > 0 && <Sugerencias key={sugerencias.map((s) => s.clave).join()} lista={sugerencias} hoy={hoy} />}

      {enMarcha.length > 0 && (
        <section>
          <Title order={2} fz="xl" mb="md">En marcha</Title>
          <Lista repetidos={enMarcha} />
        </section>
      )}
      {pausados.length > 0 && (
        <section>
          <Title order={2} fz="xl" mb="md">En pausa</Title>
          <Lista repetidos={pausados} />
        </section>
      )}
    </Stack>
  );
}

function Lista({ repetidos }: { repetidos: Repetido[] }) {
  return (
    <Card p={0}>
      <ul className="lista">
        {repetidos.map((r, i) => {
          const traspaso = r.tipo === "traspaso";
          return (
            <li key={r.id}>
              {i > 0 && <Divider color="var(--linea)" />}
              <Group wrap="nowrap" gap="sm" pl="lg" pr="xs" py="sm">
                <IconoCategoria icono={traspaso ? "traspaso" : r.tipo === "gasto_ajeno" ? "ajeno" : r.icono} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Enlace href={`/repetidos/${r.id}`} c="inherit" truncate display="block">{r.titulo}</Enlace>
                  <Text size="sm" c="dimmed">
                    {detalle(r)}
                  </Text>
                </div>
                <Text fw={650} className="cifra" c={r.tipo === "ingreso" ? "var(--texto-positivo)" : undefined}>
                  {traspaso ? formatEuros(r.importeCent) : formatConSigno(r.tipo === "ingreso" ? r.importeCent : -r.importeCent)}
                </Text>
                <MenuRepetido id={r.id} titulo={r.titulo} pausado={r.pausado} />
              </Group>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function detalle(r: Repetido) {
  const cuando = r.siguiente
    ? `${r.frecuencia === "anual" ? "Cada año, próximo el" : "Próximo el"} ${diaCorto(r.siguiente)}`
    : r.frecuencia === "mensual" ? `Cada día ${r.dia}` : `Cada ${r.dia} de ${mesNombre(r.desde)}`;
  const donde = `${r.tipo === "traspaso" ? `de ${r.cuenta} a ${r.destino}` : r.cuenta}${r.apartado ? ` (${r.apartado})` : ""}`;
  return `${cuando}, ${donde}${r.pausado || r.automatico ? "" : ". Te pregunta"}`;
}
