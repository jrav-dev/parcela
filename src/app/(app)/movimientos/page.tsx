import { Card, Divider, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Enlace } from "@/components/enlace";
import { FilaMovimiento } from "@/components/fila-movimiento";
import { Filtros } from "@/components/filtros";
import { SelectorMes } from "@/components/selector-mes";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { getMovimientos, getOpciones, getResumenMensual, type Movimiento } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaLargo, elegirMes, mesLargo } from "@/lib/fechas";
import { leerFiltros } from "@/lib/filtros-url";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Movimientos" };

const LIMITE = 300;

export default async function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  const { id } = await exigirUsuario();
  const [sp, resumen, opciones] = await Promise.all([searchParams, getResumenMensual(db, id), getOpciones(db, id)]);
  const meses = resumen.map((r) => r.periodo);
  const periodo = elegirMes(sp.mes, meses);
  if (!periodo) return <SinDatos hayCuentas={opciones.cuentas.length > 0} />;

  const { filtro, todosLosMeses, filtrando } = leerFiltros(sp);
  const encontrados = await getMovimientos(db, id, {
    ...filtro,
    periodo: todosLosMeses ? undefined : periodo,
    limite: LIMITE + 1,
  });
  const hayMas = encontrados.length > LIMITE;
  const movimientos = encontrados.slice(0, LIMITE);

  // Mirando una sola cuenta, un traspaso sí entra o sale de ella.
  const cuenta = opciones.cuentas.find((c) => c.id === filtro.cuentaId)?.nombre;
  const efecto = (m: Movimiento) => {
    if (m.tipo !== "traspaso") return m.tipo === "ingreso" ? m.importeCent : -m.importeCent;
    if (!cuenta) return 0;
    return m.cuenta === cuenta ? -m.importeCent : m.importeCent;
  };
  const entra = movimientos.reduce((s, m) => s + Math.max(efecto(m), 0), 0);
  const sale = movimientos.reduce((s, m) => s + Math.max(-efecto(m), 0), 0);
  const dias = Map.groupBy(movimientos, (m) => m.fecha);
  const n = movimientos.length;

  const enTodos = new URLSearchParams(
    Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"),
  );
  enTodos.set("todo", "1");

  return (
    <Stack gap="xl" maw={760} mx="auto">
      <div>
        {todosLosMeses ? (
          <Title order={1} fz={{ base: 24, sm: 34 }} mih={44}>Todos los meses</Title>
        ) : (
          <SelectorMes mes={periodo} meses={meses} ruta="/movimientos" orden={1} />
        )}
        <Text c="dimmed" mt="xs" mb="lg" aria-live="polite">
          {hayMas
            ? `Se muestran los ${LIMITE} más recientes. Filtra para ver el resto.`
            : `${n} ${n === 1 ? "movimiento" : "movimientos"}.${entra || sale ? ` Entran ${formatEuros(entra)} y salen ${formatEuros(sale)}${cuenta ? ` de ${cuenta}` : ""}.` : ""}`}
        </Text>
        <Filtros opciones={opciones} />
      </div>

      {n === 0 && (
        <div>
          <Text fw={600}>Nada coincide con estos filtros{todosLosMeses ? "" : ` en ${mesLargo(periodo).toLowerCase()}`}</Text>
          {filtrando && !todosLosMeses && <Enlace href={`/movimientos?${enTodos}`}>Buscar en todos los meses</Enlace>}
        </div>
      )}

      {[...dias].map(([fecha, lista]) => {
        const neto = lista.reduce((s, m) => s + efecto(m), 0);
        return (
          <section key={fecha}>
            <Group justify="space-between" mb="xs">
              <Title order={2} fz="md">{diaLargo(fecha)}{todosLosMeses && ` de ${fecha.slice(0, 4)}`}</Title>
              {neto !== 0 && <Text size="sm" c="dimmed" className="cifra">{formatConSigno(neto)}</Text>}
            </Group>
            <Card p={0}>
              <ul className="lista">
                {lista.map((m, i) => (
                  <li key={m.id}>
                    {i > 0 && <Divider color="var(--linea)" />}
                    <FilaMovimiento m={m} />
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}
    </Stack>
  );
}
