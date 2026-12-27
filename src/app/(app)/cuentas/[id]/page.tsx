import { Box, Group, Stack, Table, TableTbody, TableTd, TableTh, TableThead, TableTr, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Enlace } from "@/components/enlace";
import { GraficoAhorro, GraficoDias } from "@/components/grafico-ahorro";
import { SelectorCuenta } from "@/components/selector-cuenta";
import { SelectorMes } from "@/components/selector-mes";
import { db } from "@/db";
import { compararMes, getDias, mesesSeguidos, resumirMeses, type Comparacion, type Desglose } from "@/lib/ahorro";
import { getSaldos } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { elegirMes, hoy, mesNombre } from "@/lib/fechas";
import { ponerAlDia } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Ahorro por cuenta" };

const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1);

export default async function AhorroCuenta({ params, searchParams }: PageProps<"/cuentas/[id]">) {
  const usuario = await exigirUsuario();
  const [{ id: texto }, { mes: pedido }] = await Promise.all([params, searchParams]);
  if (texto !== "todas" && !/^[1-9]\d{0,8}$/.test(texto)) notFound();
  await ponerAlDia(db, usuario.id);
  const cuentaId = texto === "todas" ? null : Number(texto);
  const [saldos, dias] = await Promise.all([getSaldos(db, usuario.id), getDias(db, usuario.id, cuentaId)]);
  const cuenta = saldos.find((c) => c.id === cuentaId);
  if (cuentaId !== null && !cuenta) notFound();

  const fecha = hoy();
  const mesActual = fecha.slice(0, 7);
  const conExtra = cuentaId !== null;
  const meses = mesesSeguidos(dias, cuenta && !cuenta.activa ? null : mesActual);
  // Con la nómina adelantada ya hay datos del mes que viene, pero interesa el que está en marcha.
  const periodo = elegirMes(pedido, meses.includes(mesActual) ? [...meses, mesActual] : meses);
  const saldoCent = cuenta ? cuenta.saldoCent : saldos.reduce((s, c) => s + c.saldoCent, 0);
  const visibles = saldos.filter((c) => c.activa || c.id === cuentaId);

  return (
    <Stack gap="xl" maw={760} mx="auto">
      <div>
        <Enlace href="/cuentas" size="sm">Cuentas</Enlace>
        <Title order={1} fz={{ base: 28, sm: 34 }} mt="xs">{cuenta?.nombre ?? "Todas las cuentas"}</Title>
        <Text c="dimmed" mb="md">{cuenta ? "Saldo" : "En total"}: <span className="cifra">{formatEuros(saldoCent)}</span></Text>
        <SelectorCuenta cuentas={visibles} actual={cuentaId} mes={typeof pedido === "string" && meses.includes(pedido) ? pedido : null} />
      </div>
      {periodo ? (
        <Mes periodo={periodo} meses={meses} c={compararMes(dias, periodo, fecha, conExtra)} cuentaId={cuentaId} />
      ) : (
        <Text c="dimmed">Todavía no hay movimientos en esta cuenta.</Text>
      )}
      {periodo && meses.length > 1 && (
        <GraficoAhorro titulo="Mes a mes" meses={ventana(resumirMeses(dias, meses, conExtra), meses.indexOf(periodo))} conTraspasos={cuentaId !== null} />
      )}
    </Stack>
  );
}

/** Los últimos 12 meses o, si el elegido es más antiguo, 12 a partir de él. */
function ventana<T>(lista: T[], elegido: number) {
  const desde = Math.max(0, Math.min(elegido, lista.length - 12));
  return lista.slice(desde, desde + 12);
}

function Mes({ periodo, meses, c, cuentaId }: { periodo: string; meses: string[]; c: Comparacion; cuentaId: number | null }) {
  const nombre = mesNombre(periodo);
  const queda = c.actual.quedaCent;
  const titulo = {
    "en curso": `En ${nombre} llevas`,
    cerrado: cuentaId === null ? `En ${nombre} ahorraste` : `En ${nombre} quedaron`,
    futuro: `Para ${nombre} ya hay`,
  }[c.estado];
  return (
    <section>
      <SelectorMes mes={periodo} meses={meses} ruta={`/cuentas/${cuentaId ?? "todas"}`} orden={2} />
      <Text c="dimmed" mt="md">{titulo}</Text>
      <Text fz={{ base: 40, sm: 56 }} fw={700} lh={1.2} className="cifra" c={queda < 0 ? "red" : undefined} style={{ letterSpacing: "-0.035em" }}>
        {formatConSigno(queda)}
      </Text>
      {c.previo && <Text fz="lg" mt={4}><Diferencia queda={queda} previo={c.previo} /></Text>}
      {cuentaId === null && c.actual.extraCent > 0 && (
        <Text c="dimmed" mt={4}>Aparte, {formatConSigno(c.actual.extraCent)} extraordinarios.</Text>
      )}
      <Box mt="xl">
        <GraficoDias linea={c.linea} actual={mayuscula(nombre)} previo={c.previo && mayuscula(mesNombre(c.previo.periodo))} />
      </Box>
      <Tabla c={c} nombre={nombre} conTraspasos={cuentaId !== null} />
      <Group mt="md">
        <Enlace href={`/movimientos?mes=${periodo}${cuentaId === null ? "" : `&cuenta=${cuentaId}`}`} size="sm">Ver los movimientos de {nombre}</Enlace>
      </Group>
    </section>
  );
}

function Diferencia({ queda, previo }: { queda: number; previo: NonNullable<Comparacion["previo"]> }) {
  const mes = mesNombre(previo.periodo);
  const cuando = previo.dia ? `el ${previo.dia} de ${mes}` : `en ${mes}`;
  const cent = queda - previo.entonces.quedaCent;
  return (
    <>
      {cent === 0 ? <>Lo mismo que {cuando}.</> : (
        <>Son <Text span inherit fw={700} className="cifra">{formatEuros(Math.abs(cent))}</Text> {cent > 0 ? "más" : "menos"} que {cuando}.</>
      )}
      {previo.dia && <> {mayuscula(mes)} acabó en <span className="cifra">{formatConSigno(previo.finalCent)}</span>.</>}
    </>
  );
}

function Tabla({ c, nombre, conTraspasos }: { c: Comparacion; nombre: string; conTraspasos: boolean }) {
  const previo = c.previo?.entonces;
  const filas: [string, keyof Desglose][] = [
    ["Ha entrado", "entradasCent"],
    ["Has gastado", "gastosCent"],
    ...(conTraspasos ? ([["Traspasos", "traspasosCent"]] as [string, keyof Desglose][]) : []),
    [c.estado === "cerrado" ? "Quedó" : "Queda", "quedaCent"],
  ];
  const columnaPrevia = c.previo && `${mayuscula(mesNombre(c.previo.periodo))}${c.previo.dia ? `, día ${c.previo.dia}` : ""}`;
  return (
    <Table mt="lg" fz="md" verticalSpacing="sm" horizontalSpacing={0} borderColor="var(--linea)">
      <TableThead>
        <TableTr>
          <TableTd />
          <TableTh ta="right" fw={500} c="dimmed" fz="sm">{mayuscula(nombre)}</TableTh>
          {previo && <TableTh ta="right" pl="md" fw={500} c="dimmed" fz="sm">{columnaPrevia}</TableTh>}
        </TableTr>
      </TableThead>
      <TableTbody>
        {filas.map(([rotulo, campo]) => (
          <TableTr key={campo} fw={campo === "quedaCent" ? 700 : undefined}>
            <TableTh scope="row" fw="inherit">{rotulo}</TableTh>
            <TableTd ta="right" className="cifra">{formatConSigno(c.actual[campo])}</TableTd>
            {previo && <TableTd ta="right" pl="md" className="cifra">{formatConSigno(previo[campo])}</TableTd>}
          </TableTr>
        ))}
      </TableTbody>
    </Table>
  );
}
