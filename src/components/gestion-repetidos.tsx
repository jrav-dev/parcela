"use client";

import { ActionIcon, Alert, Button, Card, Checkbox, Divider, Group, Menu, Text, TextInput, Title } from "@mantine/core";
import { IconDots, IconPencil, IconPlayerPause, IconPlayerPlay, IconTrash } from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import { aceptarSugerencias, borrarRepetido, confirmarMes, omitirMes, pausarRepetido } from "@/app/(app)/repetidos/acciones";
import { formatConSigno, formatEuros } from "@/lib/dinero";
import { diaCorto } from "@/lib/fechas";
import type { Repetido, Sugerencia } from "@/lib/repetidos";
import { IconoCategoria } from "./icono-categoria";
import { useGuardado } from "./usar-guardado";
import { Confirmar, Ventana } from "./ventana";

export const importeCampo = (cent: number) => (cent / 100).toFixed(2).replace(".", ",");

export function MenuRepetido({ id, titulo, pausado }: { id: number; titulo: string; pausado: boolean }) {
  const [borrando, setBorrando] = useState(false);
  const { errores, enviando, guardar, limpiar } = useGuardado();
  return (
    <>
      <Menu position="bottom-end">
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" size={44} loading={enviando} aria-label={`Opciones de ${titulo}`}>
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item component={Link} href={`/repetidos/${id}`} leftSection={<IconPencil size={16} />}>Editar</Menu.Item>
          <Menu.Item
            leftSection={pausado ? <IconPlayerPlay size={16} /> : <IconPlayerPause size={16} />}
            onClick={() => guardar(() => pausarRepetido(id, !pausado), pausado ? "Vuelve a repetirse" : "En pausa")}
          >
            {pausado ? "Reanudar" : "Pausar"}
          </Menu.Item>
          <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => setBorrando(true)}>Borrar</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Ventana abierta={Boolean(errores.general)} cerrar={limpiar} titulo="No se puede reanudar">
        <Text>{errores.general}</Text>
      </Ventana>
      <Ventana abierta={borrando} cerrar={() => setBorrando(false)} titulo={`¿Dejar de repetir ${titulo}?`}>
        <Confirmar
          texto="No se volverá a apuntar. Los movimientos que ya tienes se quedan como están."
          boton="Dejar de repetir"
          peligro
          aviso="Ya no se repite"
          accion={() => borrarRepetido(id)}
          alTerminar={() => setBorrando(false)}
          cancelar={() => setBorrando(false)}
        />
      </Ventana>
    </>
  );
}

/** Un mes de un repetido que espera confirmación. */
export function Pendiente({ r, fecha, llegado }: { r: Repetido; fecha: string; llegado: boolean }) {
  const [importe, setImporte] = useState(importeCampo(r.importeCent));
  const { errores, enviando, guardar, limpiar } = useGuardado();
  const mes = fecha.slice(0, 7);
  const error = (errores as { importe?: string }).importe ?? errores.general;
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        guardar(() => confirmarMes(r.id, mes, importe), `${r.titulo}: apuntado`);
      }}
    >
      <Group px="lg" py="sm" gap="sm">
        <Group wrap="nowrap" gap="md" miw={0} style={{ flex: "1 1 200px" }}>
          <IconoCategoria icono={r.tipo === "traspaso" ? "traspaso" : r.tipo === "gasto_ajeno" ? "ajeno" : r.icono} />
          <div style={{ minWidth: 0 }}>
            <Text truncate>{r.titulo}</Text>
            <Text size="sm" c="dimmed" truncate>
              {llegado ? `Tocaba el ${diaCorto(fecha)}` : diaCorto(fecha)}, {r.cuenta}
            </Text>
          </div>
        </Group>
        <Group gap="xs" wrap="nowrap">
          <TextInput
            aria-label={`Importe de ${r.titulo}, en euros`}
            inputMode="decimal"
            autoComplete="off"
            maxLength={14}
            w={112}
            size="md"
            rightSection={<Text c="dimmed" aria-hidden>€</Text>}
            styles={{ input: { textAlign: "right", fontVariantNumeric: "tabular-nums" } }}
            value={importe}
            onChange={(e) => {
              setImporte(e.target.value.replace(/[^\d.,]/g, ""));
              limpiar();
            }}
            error={Boolean(error)}
          />
          <Button type="submit" size="md" px="md" loading={enviando}>Apuntar</Button>
          <Menu position="bottom-end">
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" size={44} disabled={enviando} aria-label={`Más opciones de ${r.titulo}`}>
                <IconDots size={20} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item onClick={() => guardar(() => omitirMes(r.id, mes), `${r.titulo}: este mes no`)}>Este mes no</Menu.Item>
              <Menu.Item component={Link} href={`/repetidos/${r.id}`}>Editar</Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
        {error && <Text role="alert" size="sm" c="var(--mantine-color-error)" w="100%">{error}</Text>}
      </Group>
    </form>
  );
}

/** Lo que se ha visto repetirse en los últimos meses. No se activa nada sin aceptarlo. */
export function Sugerencias({ lista, hoy }: { lista: Sugerencia[]; hoy: string }) {
  const [quitadas, setQuitadas] = useState<string[]>([]);
  const { errores, enviando, guardar } = useGuardado();
  const elegidas = lista.filter((s) => !quitadas.includes(s.clave));
  const ahora = elegidas.filter((s) => s.automatico && s.proxima <= hoy).length;
  return (
    <section>
      <Title order={2} fz="xl">Parece que esto se repite</Title>
      <Text c="dimmed" mt={4} mb="md" maw={560}>
        Está en tus tres últimos meses. Quita lo que no quieras; luego podrás cambiar cada uno.
      </Text>
      {errores.general && <Alert color="red" role="alert" mb="md">{errores.general}</Alert>}
      <Card p={0}>
        <ul className="lista">
          {lista.map((s, i) => {
            const nombre = s.descripcion ?? (s.tipo === "traspaso" ? "Traspaso" : s.categoria ?? "Sin categoría");
            return (
              <li key={s.clave}>
                {i > 0 && <Divider color="var(--linea)" />}
                <Checkbox.Card
                  className="fila"
                  bd={0}
                  bg="transparent"
                  checked={!quitadas.includes(s.clave)}
                  onChange={(si) => setQuitadas((q) => (si ? q.filter((c) => c !== s.clave) : [...q, s.clave]))}
                >
                  <Group wrap="nowrap" gap="md" mih={44}>
                    <Checkbox.Indicator />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <Text truncate>{nombre}</Text>
                      <Text size="sm" c="dimmed">
                        {s.destino ? `De ${s.cuenta} a ${s.destino}` : s.cuenta}{s.apartado && ` (${s.apartado})`}, el {diaCorto(s.proxima)}. {s.automatico ? "Se apunta solo" : "Te pregunta"}
                      </Text>
                    </div>
                    <Text fw={600} className="cifra" c={s.tipo === "ingreso" ? "var(--texto-positivo)" : undefined}>
                      {s.tipo === "traspaso" ? formatEuros(s.importeCent) : formatConSigno(s.tipo === "ingreso" ? s.importeCent : -s.importeCent)}
                    </Text>
                  </Group>
                </Checkbox.Card>
              </li>
            );
          })}
        </ul>
      </Card>
      <Group mt="md" gap="md">
        <Button
          size="md"
          disabled={!elegidas.length}
          loading={enviando}
          onClick={() => guardar(() => aceptarSugerencias(elegidas.map((s) => s.clave)), "Se repetirán a partir de ahora")}
        >
          {elegidas.length === 1 ? "Repetir este" : `Repetir estos ${elegidas.length}`}
        </Button>
        {ahora > 0 && (
          <Text size="sm" c="dimmed" flex="1 1 240px">
            {ahora === 1 ? "Uno ya tocaba y se apuntará ahora." : `${ahora} ya tocaban y se apuntarán ahora.`}
          </Text>
        )}
      </Group>
    </section>
  );
}
