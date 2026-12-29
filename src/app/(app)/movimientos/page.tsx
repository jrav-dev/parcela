import { Stack, Text, Title } from "@mantine/core";
import type { Metadata } from "next";
import { Enlace } from "@/components/enlace";
import { EnlaceBoton } from "@/components/enlace-boton";
import { Filtros } from "@/components/filtros";
import { ListaMovimientos } from "@/components/lista-movimientos";
import { SelectorAnio, SelectorMes } from "@/components/selector-mes";
import { SinDatos } from "@/components/sin-datos";
import { db } from "@/db";
import { aniosCon } from "@/lib/anio";
import { getMovimientos, getOpciones, getResumenMensual, type Movimiento } from "@/lib/consultas";
import { formatEuros } from "@/lib/dinero";
import { elegirMes, hoy, mesesVisibles, mesLargo, mesNombre } from "@/lib/fechas";
import { leerFiltros, POR_TANDA } from "@/lib/filtros-url";
import { exigirUsuario } from "@/lib/sesion";

export const metadata: Metadata = { title: "Movimientos" };

export default async function Movimientos({ searchParams }: PageProps<"/movimientos">) {
  const { id } = await exigirUsuario();
  const [sp, resumen, opciones] = await Promise.all([searchParams, getResumenMensual(db, id), getOpciones(db, id)]);
  const fecha = hoy();
  const mesActual = fecha.slice(0, 7);
  const meses = mesesVisibles(resumen.map((r) => r.periodo), mesActual);
  const periodo = elegirMes(sp.mes, meses, mesActual);
  if (!periodo) return <SinDatos hayCuentas={opciones.cuentas.length > 0} />;

  const { filtro, todosLosMeses, anio: pedido, tandas, filtrando } = leerFiltros(sp);
  const anios = aniosCon(meses, fecha);
  const anio = pedido && anios.includes(pedido) ? pedido : undefined;
  const unMes = !todosLosMeses && !anio;
  // Al volver de un año a un mes: el elegido si es de ese año, y si no su último mes.
  const mesDeVuelta = anio && !periodo.startsWith(String(anio)) ? meses.findLast((m) => m.startsWith(String(anio)))! : periodo;
  const limite = tandas * POR_TANDA;
  const encontrados = await getMovimientos(db, id, {
    ...filtro,
    periodo: unMes ? periodo : undefined,
    anio,
    limite: limite + 1,
  });
  const hayMas = encontrados.length > limite;
  const movimientos = encontrados.slice(0, limite);

  // Mirando una sola cuenta, un traspaso sí entra o sale de ella.
  const cuenta = opciones.cuentas.find((c) => c.id === filtro.cuentaId)?.nombre;
  const efecto = (m: Movimiento) => {
    if (m.tipo !== "traspaso") return m.tipo === "ingreso" ? m.importeCent : -m.importeCent;
    if (!cuenta) return 0;
    return m.cuenta === cuenta ? -m.importeCent : m.importeCent;
  };
  const entra = movimientos.reduce((s, m) => s + Math.max(efecto(m), 0), 0);
  const sale = movimientos.reduce((s, m) => s + Math.max(-efecto(m), 0), 0);
  const dias = [...Map.groupBy(movimientos, (m) => m.fecha)].map(([fecha, lista]) => ({
    fecha,
    lista,
    netoCent: lista.reduce((s, m) => s + efecto(m), 0),
  }));
  const n = movimientos.length;

  const con = (clave: string, valor: string) => {
    const p = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => typeof e[1] === "string"));
    p.set(clave, valor);
    return `/movimientos?${p}`;
  };

  return (
    <Stack gap="xl" maw={760} mx="auto">
      <div>
        {todosLosMeses ? (
          <Title order={1} fz={{ base: 24, sm: 34 }} mih={44}>Todos los meses</Title>
        ) : anio ? (
          <SelectorAnio anio={anio} anios={anios} en="/movimientos" />
        ) : (
          <SelectorMes mes={periodo} meses={meses} ruta="/movimientos" orden={1} />
        )}
        <Text c="dimmed" mt="xs" mb="lg" aria-live="polite">
          {hayMas
            ? `Se muestran los ${n} más recientes.`
            : `${n} ${n === 1 ? "movimiento" : "movimientos"}.${entra || sale ? ` Entran ${formatEuros(entra)} y salen ${formatEuros(sale)}${cuenta ? ` de ${cuenta}` : ""}.` : ""}`}
        </Text>
        <Filtros opciones={opciones} anio={anio ?? Number(periodo.slice(0, 4))} mes={mesDeVuelta} />
      </div>

      {n === 0 && (
        <div>
          <Text fw={600}>
            {!filtrando
              ? `Todavía no has apuntado nada en ${anio ?? mesNombre(periodo)}`
              : `Nada coincide con estos filtros${todosLosMeses ? "" : ` en ${anio ?? mesLargo(periodo).toLowerCase()}`}`}
          </Text>
          {filtrando && !todosLosMeses && <Enlace href={con("todo", "1")}>Buscar en todos los meses</Enlace>}
        </div>
      )}

      {n > 0 && <ListaMovimientos dias={dias} opciones={opciones} conAnio={todosLosMeses || Boolean(anio)} />}
      {hayMas && (
        <EnlaceBoton href={con("tandas", String(tandas + 1))} variant="default" size="md" scroll={false}>Ver más antiguos</EnlaceBoton>
      )}
    </Stack>
  );
}
