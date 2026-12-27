import { Card, Divider, Group, Text, Title } from "@mantine/core";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto } from "@/lib/fechas";
import type { Repetido } from "@/lib/repetidos";
import { Enlace } from "./enlace";
import { Pendiente } from "./gestion-repetidos";
import { IconoCategoria } from "./icono-categoria";

/** Lo que aún no ha pasado este mes: primero lo que hay que confirmar, luego lo que está por llegar. */
export function FaltaEsteMes({ repetidos, hoy }: { repetidos: Repetido[]; hoy: string }) {
  if (!repetidos.length) return null;
  const mes = hoy.slice(0, 7);
  const faltan = repetidos
    .flatMap((r) => [
      ...r.pendientes.map((fecha) => ({ r, fecha, llegado: true })),
      ...(r.siguiente?.startsWith(mes) ? [{ r, fecha: r.siguiente, llegado: false }] : []),
    ])
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const suma = (entra: boolean) =>
    faltan.filter(({ r }) => r.tipo !== "traspaso" && (r.tipo === "ingreso") === entra).reduce((s, { r }) => s + r.importeCent, 0);
  const [sale, entra] = [suma(false), suma(true)];

  return (
    <section>
      <Group justify="space-between" align="baseline">
        <Title order={2} fz={{ base: 24, sm: 28 }}>Lo que falta este mes</Title>
        <Enlace href="/repetidos" size="sm">Ver repetidos</Enlace>
      </Group>
      {faltan.length === 0 ? (
        <Text c="dimmed" mt={4}>Nada: todo lo que se repite ya está apuntado.</Text>
      ) : (
        <>
          <Text c="dimmed" mt={4} mb="md">
            {[sale > 0 && `Quedan ${formatEuros(sale)} por pagar`, entra > 0 && `${sale > 0 ? "y" : "Quedan"} ${formatEuros(entra)} por entrar`].filter(Boolean).join(" ") || "Solo quedan traspasos"}.
          </Text>
          <Card p={0}>
            <ul className="lista">
              {faltan.map(({ r, fecha, llegado }, i) => (
                <li key={`${r.id}-${fecha}`}>
                  {i > 0 && <Divider color="var(--linea)" />}
                  {r.automatico ? <Previsto r={r} fecha={fecha} /> : <Pendiente r={r} fecha={fecha} llegado={llegado} />}
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </section>
  );
}

function Previsto({ r, fecha }: { r: Repetido; fecha: string }) {
  const traspaso = r.tipo === "traspaso";
  return (
    <Group wrap="nowrap" gap="md" px="lg" py="sm" mih={60}>
      <IconoCategoria icono={traspaso ? "traspaso" : r.tipo === "gasto_ajeno" ? "ajeno" : r.icono} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text truncate>{r.titulo}</Text>
        <Text size="sm" c="dimmed" truncate>{diaCorto(fecha)}, se apunta solo</Text>
      </div>
      <Text fw={600} className="cifra" c="dimmed">
        {traspaso ? formatEuros(r.importeCent) : formatConSigno(r.tipo === "ingreso" ? r.importeCent : -r.importeCent)}
      </Text>
    </Group>
  );
}
