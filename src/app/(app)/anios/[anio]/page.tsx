import { SimpleGrid, Stack, Table, TableTbody, TableTd, TableTh, TableThead, TableTr, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Enlace } from "@/components/enlace";
import { GraficoAnio } from "@/components/grafico-anio";
import { SelectorAnio } from "@/components/selector-mes";
import { db } from "@/db";
import { getDias } from "@/lib/ahorro";
import { aniosCon, getCategoriasDeAnio, resumirAnio, type CategoriaDeAnio, type ResumenAnio } from "@/lib/anio";
import { getSaldos } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto, hoy } from "@/lib/fechas";
import { ponerAlDia } from "@/lib/repetidos";
import { exigirUsuario } from "@/lib/sesion";

export async function generateMetadata({ params }: PageProps<"/anios/[anio]">): Promise<Metadata> {
  const { anio } = await params;
  return { title: /^20\d{2}$/.test(anio) ? anio : "Año" };
}

export default async function Anio({ params }: PageProps<"/anios/[anio]">) {
  const { id } = await exigirUsuario();
  const { anio: texto } = await params;
  if (!/^20\d{2}$/.test(texto)) notFound();
  const anio = Number(texto);
  await ponerAlDia(db, id);
  const fecha = hoy();
  const [dias, saldos, categorias] = await Promise.all([getDias(db, id, null), getSaldos(db, id), getCategoriasDeAnio(db, id, anio, fecha)]);
  const anios = aniosCon(dias.map((d) => d.periodo), fecha);
  if (!anios.includes(anio)) notFound();
  const r = resumirAnio(dias, anio, fecha, saldos.reduce((s, c) => s + c.saldoInicialCent, 0));
  const { ahorroCent, ingresosCent, gastosCent, extraCent } = r.actual;
  const titulo = { "en curso": "En lo que va de año", cerrado: `En ${anio}`, futuro: `Para ${anio} ya hay apuntado` }[r.estado];
  const verbo = r.estado === "futuro" ? "" : ahorroCent < 0 ? " has gastado más de lo que ha entrado" : r.estado === "cerrado" ? " ahorraste" : " has ahorrado";

  return (
    <Stack gap={48} maw={760} mx="auto">
      <section>
        <Enlace href="/panel" size="sm">Panel</Enlace>
        <SelectorAnio anio={anio} anios={anios} en="/anios" />
        <Text c="dimmed" mt="md">{titulo}{verbo}</Text>
        <Text fz={{ base: 40, sm: 56 }} fw={700} lh={1.2} className="cifra" c={ahorroCent < 0 ? "red" : undefined} style={{ letterSpacing: "-0.035em" }}>
          {formatConSigno(ahorroCent)}
        </Text>
        {r.previo && <Text fz="lg" mt={4}><Diferencia cent={ahorroCent - r.previo.ahorroCent} previo={r.previo} /></Text>}
        {extraCent > 0 && <Text c="dimmed" mt={4}>Aparte, {formatConSigno(extraCent)} extraordinarios.</Text>}
        <SimpleGrid component="dl" cols={{ base: 2, sm: r.estado === "futuro" ? 2 : 4 }} spacing="lg" mt="xl" mb={0}>
          <Dato nombre={r.estado === "cerrado" ? "Entró" : "Ha entrado"} cent={ingresosCent} />
          <Dato nombre={r.estado === "cerrado" ? "Gastaste" : "Has gastado"} cent={gastosCent} />
          {r.estado !== "futuro" && (
            <>
              <Dato nombre="Empezaste con" cent={r.empezoCent} />
              <Dato nombre={r.estado === "cerrado" ? "Acabaste con" : "Tienes ahora"} cent={r.quedaCent + r.adelantadoCent} />
            </>
          )}
        </SimpleGrid>
        {r.adelantadoCent !== 0 && (
          <Text size="sm" c="dimmed" mt="md">
            Lo que tienes ahora incluye {formatConSigno(r.adelantadoCent)} ya apuntados para los próximos meses.
          </Text>
        )}
      </section>

      {r.estado !== "futuro" && (
        <section>
          <Title order={2} fz="lg" mb="md">Ahorro mes a mes</Title>
          <GraficoAnio anio={anio} meses={r.meses} />
        </section>
      )}

      <section>
        <Title order={2} fz="lg" mb="xs">En qué se {r.estado === "cerrado" ? "fue" : "ha ido"}</Title>
        <Categorias lista={categorias} anio={anio} previo={r.previo} />
        <Enlace href={`/movimientos?anio=${anio}`} size="sm" mt="md" display="inline-block">Ver los movimientos de {anio}</Enlace>
      </section>
    </Stack>
  );
}

function Dato({ nombre, cent }: { nombre: string; cent: number }) {
  return (
    <div>
      <Text component="dt" size="sm" c="dimmed">{nombre}</Text>
      <Text component="dd" m={0} fz="lg" fw={600} className="cifra">{formatEuros(cent)}</Text>
    </div>
  );
}

type Previo = NonNullable<ResumenAnio["previo"]>;

function Diferencia({ cent, previo }: { cent: number; previo: Previo }) {
  const cuando = previo.hasta ? `en ${previo.anio} por estas fechas` : `en ${previo.anio}`;
  if (cent === 0) return <>Lo mismo que {cuando}.</>;
  return <>Son <Text span inherit fw={700} className="cifra">{formatEuros(Math.abs(cent))}</Text> {cent > 0 ? "más" : "menos"} que {cuando}.</>;
}

function Categorias({ lista, anio, previo }: { lista: CategoriaDeAnio[]; anio: number; previo: Previo | null }) {
  // Sin comparación, lo que solo se gastó el año anterior no viene a cuento.
  const visibles = previo ? lista : lista.filter((c) => c.actualCent > 0);
  if (!visibles.length) return <Text c="dimmed">No hay gastos apuntados.</Text>;
  const h = previo?.hasta;
  const hasta = h && (h.dia === 31 ? `, hasta ${diaCorto(`${h.mes}-01`).split(" ").at(-1)}` : `, hasta el ${diaCorto(`${h.mes}-${String(h.dia).padStart(2, "0")}`)}`);
  return (
    <Table fz="md" verticalSpacing="sm" horizontalSpacing={0} borderColor="var(--linea)">
      <TableThead>
        <TableTr>
          <TableTh fw={500} c="dimmed" fz="sm">Categoría</TableTh>
          <TableTh ta="right" fw={500} c="dimmed" fz="sm">{anio}</TableTh>
          {previo && <TableTh ta="right" pl="md" fw={500} c="dimmed" fz="sm">{previo.anio}{hasta}</TableTh>}
        </TableTr>
      </TableThead>
      <TableTbody>
        {visibles.map((c) => (
          <TableTr key={c.filtro ?? "ajeno"}>
            <TableTh scope="row" fw={400}>
              {c.filtro && c.actualCent > 0 ? <Enlace href={`/movimientos?anio=${anio}&${c.filtro}`} inherit c="inherit" underline="always">{c.nombre}</Enlace> : c.nombre}
            </TableTh>
            <TableTd ta="right" fw={600} className="cifra">{formatEuros(c.actualCent)}</TableTd>
            {previo && <TableTd ta="right" pl="md" c="dimmed" className="cifra">{formatEuros(c.previoCent)}</TableTd>}
          </TableTr>
        ))}
      </TableTbody>
    </Table>
  );
}
