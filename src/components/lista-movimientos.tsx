"use client";

import { ActionIcon, Button, Card, Checkbox, Divider, Group, Stack, Text, Title } from "@mantine/core";
import { IconTrash, IconX } from "@tabler/icons-react";
import { useRef, useState } from "react";
import { borrarElegidos } from "@/app/(app)/movimientos/acciones";
import { claseDe } from "@/lib/cambios";
import type { Movimiento, Opciones } from "@/lib/consultas";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaLargo } from "@/lib/fechas";
import { CambiarElegidos } from "./cambiar-elegidos";
import { ContenidoFila, FilaMovimiento } from "./fila-movimiento";
import clases from "./lista-movimientos.module.css";
import { Confirmar, Ventana } from "./ventana";

type Dia = { fecha: string; lista: Movimiento[]; netoCent: number };

export const contar = (n: number) => `${n} ${n === 1 ? "movimiento" : "movimientos"}`;

/** Los movimientos por días. Al seleccionar, tocar uno lo elige en vez de abrirlo. */
export function ListaMovimientos({ dias, opciones, conAnio }: { dias: Dia[]; opciones: Opciones; conAnio: boolean }) {
  const [seleccionando, setSeleccionando] = useState(false);
  const [marcados, setMarcados] = useState<ReadonlySet<number>>(new Set());
  const [ventana, setVentana] = useState<"cambiar" | "borrar" | null>(null);
  const boton = useRef<HTMLButtonElement>(null);

  // Solo cuentan los que se ven: al filtrar no puede quedar elegido algo que no está en pantalla.
  const todos = dias.flatMap((d) => d.lista);
  const elegidos = todos.filter((m) => marcados.has(m.id));
  const n = elegidos.length;
  const unaClase = new Set(elegidos.map((m) => claseDe(m.tipo))).size === 1;
  const total = formatEuros(elegidos.reduce((s, m) => s + m.importeCent, 0));
  const cambiables = elegidos.filter((m) => !m.redondeoDeId);
  const puedeLlevarRedondeo = elegidos.some((m) => claseDe(m.tipo) === "gasto") && opciones.cuentas.some((c) => c.redondeoDestinoId);

  function marcar(lista: Movimiento[], si: boolean) {
    setMarcados((antes) => {
      const nuevos = new Set(antes);
      for (const m of lista) {
        if (si) nuevos.add(m.id);
        else nuevos.delete(m.id);
      }
      return nuevos;
    });
  }

  function terminar() {
    setVentana(null);
    setSeleccionando(false);
    setMarcados(new Set());
    boton.current?.focus();
  }

  return (
    <Stack gap="xl">
      <Group justify="flex-end" mt={-16} mb={-20}>
        <Button
          ref={boton}
          variant="subtle"
          px="xs"
          mr={-10}
          onClick={() => (seleccionando ? marcar(todos, n < todos.length) : setSeleccionando(true))}
        >
          {!seleccionando ? "Seleccionar" : n < todos.length ? `Elegir ${todos.length === 1 ? "este" : `los ${todos.length}`}` : "No elegir ninguno"}
        </Button>
      </Group>

      {dias.map(({ fecha, lista, netoCent }) => {
        const dia = `${diaLargo(fecha)}${conAnio ? ` de ${fecha.slice(0, 4)}` : ""}`;
        const suyos = lista.filter((m) => marcados.has(m.id)).length;
        return (
          <section key={fecha}>
            <Group justify="space-between" wrap="nowrap" mb="xs">
              <Group gap="md" wrap="nowrap" pl={seleccionando ? 20 : 0}>
                {seleccionando && (
                  <Checkbox
                    aria-label={`Elegir todo lo del ${dia}`}
                    checked={suyos === lista.length}
                    indeterminate={suyos > 0 && suyos < lista.length}
                    onChange={() => marcar(lista, suyos < lista.length)}
                  />
                )}
                <Title order={2} fz="md">{dia}</Title>
              </Group>
              {netoCent !== 0 && <Text size="sm" c="dimmed" className="cifra">{formatConSigno(netoCent)}</Text>}
            </Group>
            <Card p={0}>
              <ul className="lista">
                {lista.map((m, i) => (
                  <li key={m.id}>
                    {i > 0 && <Divider color="var(--linea)" />}
                    {seleccionando ? (
                      <Checkbox.Card className="fila" bd={0} bg="transparent" checked={marcados.has(m.id)} onChange={(si) => marcar([m], si)}>
                        <ContenidoFila m={m} antes={<Checkbox.Indicator />} />
                      </Checkbox.Card>
                    ) : (
                      <FilaMovimiento m={m} />
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        );
      })}

      {seleccionando && (
        <div className={clases.barra} role="group" aria-label="Movimientos elegidos">
          <ActionIcon variant="subtle" color="gray" size={44} aria-label="Dejar de seleccionar" onClick={terminar}>
            <IconX size={20} />
          </ActionIcon>
          <div role="status">
            <Text fw={600} truncate>{n === 0 ? "Elige movimientos" : `${n} ${n === 1 ? "elegido" : "elegidos"}`}</Text>
            {n > 0 && unaClase && <Text size="sm" c="dimmed" className="cifra">{total}</Text>}
          </div>
          <Button size="md" px="md" disabled={!cambiables.length} onClick={() => setVentana("cambiar")}>Cambiar</Button>
          <ActionIcon variant="subtle" color="red" size={44} disabled={!n} aria-label="Borrar los elegidos" onClick={() => setVentana("borrar")}>
            <IconTrash size={20} />
          </ActionIcon>
        </div>
      )}

      <Ventana abierta={ventana === "cambiar"} cerrar={() => setVentana(null)} titulo={`Cambiar ${contar(cambiables.length)}`}>
        <CambiarElegidos elegidos={cambiables} redondeos={n - cambiables.length} opciones={opciones} alTerminar={terminar} />
      </Ventana>
      <Ventana abierta={ventana === "borrar"} cerrar={() => setVentana(null)} titulo={`¿Borrar ${contar(n)}?`}>
        <Confirmar
          texto={`${unaClase ? `Suman ${total}. ` : ""}Se recalcularán los saldos.${puedeLlevarRedondeo ? " Si alguno lleva redondeo, se borrará con él." : ""} No se puede deshacer.`}
          boton={`Borrar ${contar(n)}`}
          peligro
          aviso={n === 1 ? "Movimiento borrado" : `${n} movimientos borrados`}
          accion={() => borrarElegidos(elegidos.map((m) => m.id))}
          alTerminar={terminar}
          cancelar={() => setVentana(null)}
        />
      </Ventana>
    </Stack>
  );
}
