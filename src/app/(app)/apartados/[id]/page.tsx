import { Badge, Box, Card, ColorSwatch, Divider, Group, Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Enlace } from "@/components/enlace";
import { FilaMovimiento } from "@/components/fila-movimiento";
import { AccionesApartado, MoverDinero } from "@/components/gestion-apartados";
import { IconoCategoria } from "@/components/icono-categoria";
import { ProgresoObjetivo } from "@/components/progreso-objetivo";
import { db } from "@/db";
import { getApartado, getApartados } from "@/lib/consultas";
import { colorApartado } from "@/lib/colores";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto } from "@/lib/fechas";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Apartado" };

const LIMITE = 300;

export default async function DetalleApartado({ params }: PageProps<"/apartados/[id]">) {
  const usuario = await exigirUsuario();
  const { id: texto } = await params;
  if (!/^[1-9]\d{0,8}$/.test(texto)) notFound();
  const [a, grupos] = await Promise.all([getApartado(db, usuario.id, Number(texto)), getApartados(db, usuario.id)]);
  if (!a) notFound();

  const grupo = grupos.find((g) => g.cuenta.id === a.cuentaId);
  const color = colorApartado(a.color).fondo;
  const entrado = a.historial.reduce((s, h) => s + Math.max(h.cent, 0), 0);
  const salido = a.historial.reduce((s, h) => s + Math.max(-h.cent, 0), 0);

  return (
    <Stack gap="xl" maw={760} mx="auto">
      <div>
        <Enlace href="/apartados" size="sm">Todos los apartados</Enlace>
        <Group gap="sm" mt="sm" wrap="nowrap">
          <ColorSwatch size={18} radius={5} color={color} withShadow={false} aria-hidden />
          <Title order={1} fz={{ base: 28, sm: 34 }}>{a.nombre}</Title>
          {a.cerrado && <Badge color="gray" variant="light" tt="none">Cerrado</Badge>}
        </Group>
        <Text fz={{ base: 40, sm: 56 }} fw={700} lh={1.2} className="cifra" c={a.saldoCent < 0 ? "red" : undefined} style={{ letterSpacing: "-0.035em" }}>
          {formatEuros(a.saldoCent)}
        </Text>
        <Text c="dimmed">Han entrado {formatEuros(entrado)} y han salido {formatEuros(salido)}.</Text>
        {a.objetivoCent && !a.cerrado && <ProgresoObjetivo nombre={a.nombre} saldoCent={a.saldoCent} objetivoCent={a.objetivoCent} color={color} />}
      </div>

      <Group gap="xs">
        {!a.cerrado && grupo && <MoverDinero cuentaId={a.cuentaId} apartados={grupo.apartados} libreCent={grupo.libreCent} desde={a.id} />}
        <AccionesApartado
          apartado={{ id: a.id, cuentaId: a.cuentaId, nombre: a.nombre, objetivoCent: a.objetivoCent, recibeIntereses: a.recibeIntereses, cerrado: a.cerrado }}
          saldoCent={a.saldoCent}
          tieneMovimientos={a.historial.some((h) => h.clase === "movimiento")}
        />
      </Group>

      <section>
        <Title order={2} fz="lg" mb="sm">Historial</Title>
        {!a.historial.length ? (
          <Text c="dimmed">Todavía no ha entrado ni salido dinero.</Text>
        ) : (
          <Card p={0}>
            <ul className="lista">
              {a.historial.slice(0, LIMITE).map((h, i) => (
                <li key={h.clase === "cambio" ? `c${h.id}` : `m${h.m.id}`}>
                  {i > 0 && <Divider color="var(--linea)" />}
                  {h.clase === "movimiento" ? (
                    <FilaMovimiento m={h.m} conFecha enApartado />
                  ) : (
                    <Box px={20} py={10}>
                      <Group wrap="nowrap" gap="md" mih={40}>
                        <IconoCategoria icono="traspaso" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Text truncate>{h.cent > 0 ? "Desde" : "Hacia"} {h.otro}</Text>
                          <Text size="sm" c="dimmed">{diaCorto(h.fecha)}, cambio de reparto</Text>
                        </div>
                        <Text fw={600} className="cifra" c={h.cent > 0 ? "var(--texto-positivo)" : undefined}>{formatConSigno(h.cent)}</Text>
                      </Group>
                    </Box>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {a.historial.length > LIMITE && <Text size="sm" c="dimmed" mt="sm">Se muestran los {LIMITE} más recientes.</Text>}
      </section>
    </Stack>
  );
}
