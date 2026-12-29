"use client";

import { ActionIcon, Alert, Button, Card, Divider, Group, Menu, SegmentedControl, Select, Switch, Text, TextInput, Title } from "@mantine/core";
import { IconArrowDown, IconArrowUp, IconDots, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { useState } from "react";
import { borrarCategoria, guardarCategoria, ordenarCategorias } from "@/app/(app)/ajustes/acciones";
import type { GrupoCategoria } from "@/db/schema";
import type { Categoria, DatosCategoria } from "@/lib/categorias";
import { CLAVES_ICONO, ICONOS_CATEGORIA, type ClaveIcono } from "@/lib/iconos";
import { Grupo, Opcion } from "./campos-movimiento";
import { Enlace } from "./enlace";
import clases from "./formulario.module.css";
import { IconoCategoria } from "./icono-categoria";
import { useGuardado } from "./usar-guardado";
import { Confirmar, Formulario, Ventana } from "./ventana";

const GRUPOS: Record<GrupoCategoria, string> = { gasto_variable: "Gastos variables", gasto_fijo: "Gastos fijos", ingreso: "Ingresos" };

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const usosDe = (c: Categoria) =>
  [c.movimientos && cuantos(c.movimientos, "movimiento", "movimientos"), c.repetidos && cuantos(c.repetidos, "repetido", "repetidos")]
    .filter(Boolean)
    .join(" y ");

export function NuevaCategoria() {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <Button leftSection={<IconPlus size={18} aria-hidden />} onClick={() => setAbierta(true)}>Nueva categoría</Button>
      <Ventana abierta={abierta} cerrar={() => setAbierta(false)} titulo="Nueva categoría">
        <FormularioCategoria categoria={null} alTerminar={() => setAbierta(false)} />
      </Ventana>
    </>
  );
}

export function GrupoDeCategorias({ grupo, categorias }: { grupo: GrupoCategoria; categorias: Categoria[] }) {
  // Mientras se ordena se trabaja con una copia, y se guarda todo de una vez.
  const [orden, setOrden] = useState<number[] | null>(null);
  const { errores, enviando, guardar, limpiar } = useGuardado();
  const suyas = categorias.filter((c) => c.grupo === grupo);
  const lista = orden ? orden.flatMap((id) => suyas.find((c) => c.id === id) ?? []) : suyas;

  function mover(i: number, a: number) {
    const nuevo = lista.map((c) => c.id);
    [nuevo[i], nuevo[a]] = [nuevo[a], nuevo[i]];
    setOrden(nuevo);
  }
  function dejar() {
    setOrden(null);
    limpiar();
  }

  return (
    <section>
      <Group justify="space-between" wrap="nowrap" mb="xs" mih={36}>
        <Title order={3} fz="md">{GRUPOS[grupo]}</Title>
        {orden ? (
          <Group gap={4} wrap="nowrap">
            <Button variant="subtle" size="compact-md" onClick={dejar} disabled={enviando}>Cancelar</Button>
            <Button size="compact-md" loading={enviando} onClick={() => guardar(() => ordenarCategorias(grupo, orden), "Orden guardado", dejar)}>Guardar</Button>
          </Group>
        ) : (
          suyas.length > 1 && <Button variant="subtle" size="compact-md" onClick={() => setOrden(suyas.map((c) => c.id))}>Ordenar</Button>
        )}
      </Group>
      {errores.general && <Alert color="red" role="alert" mb="sm">{errores.general}</Alert>}
      {lista.length === 0 ? (
        <Text c="dimmed">No tienes ninguna.</Text>
      ) : (
        <Card p={0}>
          <ul className="lista">
            {lista.map((c, i) => (
              <li key={c.id}>
                {i > 0 && <Divider color="var(--linea)" />}
                <Group wrap="nowrap" gap="md" pl="lg" pr="xs" py={6} mih={56}>
                  <IconoCategoria icono={c.icono} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Text truncate>{c.nombre}</Text>
                    <Text size="sm" c="dimmed" truncate>
                      {c.movimientos > 0 && !orden ? (
                        <Enlace href={`/movimientos?categoria=${c.id}&todo=1`} inherit c="inherit" underline="always">{usosDe(c)}</Enlace>
                      ) : (
                        usosDe(c) || "Sin usar"
                      )}
                      {c.extraordinaria && ", extraordinaria"}
                    </Text>
                  </div>
                  {orden ? (
                    <Group gap={0} wrap="nowrap">
                      <ActionIcon variant="subtle" color="gray" size={44} disabled={i === 0 || enviando} aria-label={`Subir ${c.nombre}`} onClick={() => mover(i, i - 1)}>
                        <IconArrowUp size={20} />
                      </ActionIcon>
                      <ActionIcon variant="subtle" color="gray" size={44} disabled={i === lista.length - 1 || enviando} aria-label={`Bajar ${c.nombre}`} onClick={() => mover(i, i + 1)}>
                        <IconArrowDown size={20} />
                      </ActionIcon>
                    </Group>
                  ) : (
                    <MenuCategoria categoria={c} categorias={categorias} />
                  )}
                </Group>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

function MenuCategoria({ categoria: c, categorias }: { categoria: Categoria; categorias: Categoria[] }) {
  const [ventana, setVentana] = useState<"editar" | "borrar" | null>(null);
  const cerrar = () => setVentana(null);
  return (
    <>
      <Menu position="bottom-end">
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" size={44} aria-label={`Opciones de ${c.nombre}`}>
            <IconDots size={20} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPencil size={16} />} onClick={() => setVentana("editar")}>Editar</Menu.Item>
          <Menu.Item color="red" leftSection={<IconTrash size={16} />} onClick={() => setVentana("borrar")}>Borrar</Menu.Item>
        </Menu.Dropdown>
      </Menu>
      <Ventana abierta={ventana === "editar"} cerrar={cerrar} titulo="Editar categoría">
        <FormularioCategoria categoria={c} alTerminar={cerrar} />
      </Ventana>
      <Ventana abierta={ventana === "borrar"} cerrar={cerrar} titulo={`¿Borrar ${c.nombre}?`}>
        {usosDe(c) ? (
          <BorrarEnUso categoria={c} otras={categorias.filter((o) => o.id !== c.id && (o.grupo === "ingreso") === (c.grupo === "ingreso"))} alTerminar={cerrar} />
        ) : (
          <Confirmar
            texto="No la usa ningún movimiento. No se puede deshacer."
            boton="Borrar"
            peligro
            aviso="Categoría borrada"
            accion={() => borrarCategoria(c.id)}
            alTerminar={cerrar}
            cancelar={cerrar}
          />
        )}
      </Ventana>
    </>
  );
}

/** Los movimientos no se pierden: se elige a qué categoría pasan. */
function BorrarEnUso({ categoria: c, otras, alTerminar }: { categoria: Categoria; otras: Categoria[]; alTerminar: () => void }) {
  const { errores, enviando, guardar, limpiar } = useGuardado();
  const [destino, setDestino] = useState<string | null>(null);
  const elegida = otras.find((o) => String(o.id) === destino);
  return (
    <Formulario
      alEnviar={() =>
        guardar(() => borrarCategoria(c.id, destino === null ? undefined : destino === "ninguna" ? null : Number(destino)), "Categoría borrada", alTerminar)
      }
      enviando={enviando}
      boton={elegida ? `Pasar a ${elegida.nombre} y borrar` : "Borrar categoría"}
      peligro
      error={errores.general}
    >
      <Text>Tiene {usosDe(c)}. No se borran: elige a qué categoría pasan.</Text>
      <Select
        size="md"
        label="Pasan a"
        placeholder="Elige una"
        searchable
        nothingFoundMessage="Ninguna coincide"
        value={destino}
        onChange={(v) => {
          setDestino(v);
          limpiar();
        }}
        error={errores.destino}
        data={[
          { value: "ninguna", label: "Sin categoría" },
          ...(["gasto_variable", "gasto_fijo", "ingreso"] as const)
            .map((g) => ({ group: GRUPOS[g], items: otras.filter((o) => o.grupo === g).map((o) => ({ value: String(o.id), label: o.nombre })) }))
            .filter((g) => g.items.length > 0),
        ]}
      />
      {elegida && elegida.grupo !== c.grupo && (
        <Text size="sm">Pasarán a contar como gastos {elegida.grupo === "gasto_fijo" ? "fijos" : "variables"}, también en los meses anteriores.</Text>
      )}
      {elegida && elegida.extraordinaria !== c.extraordinaria && (
        <Text size="sm">
          {elegida.extraordinaria ? "Dejarán de contar en el ahorro, también en los meses anteriores." : "Pasarán a contar en el ahorro, también en los meses anteriores."}
        </Text>
      )}
      <Text size="sm" c="dimmed">No se puede deshacer.</Text>
    </Formulario>
  );
}

function FormularioCategoria({ categoria: c, alTerminar }: { categoria: Categoria | null; alTerminar: () => void }) {
  const { errores, enviando, guardar } = useGuardado();
  const [d, setD] = useState<DatosCategoria & { extraordinaria: boolean }>({
    nombre: c?.nombre ?? "",
    grupo: c?.grupo ?? "gasto_variable",
    icono: CLAVES_ICONO.includes(c?.icono as ClaveIcono) ? (c!.icono as ClaveIcono) : "otros",
    extraordinaria: c?.extraordinaria ?? false,
  });
  const usos = c && usosDe(c);
  const ingreso = d.grupo === "ingreso";
  return (
    <Formulario
      alEnviar={() => guardar(() => guardarCategoria(c?.id ?? null, d), c ? "Cambios guardados" : "Categoría creada", alTerminar)}
      enviando={enviando}
      boton={c ? "Guardar cambios" : "Crear categoría"}
      error={errores.general}
    >
      <TextInput
        size="md" label="Nombre" placeholder="Gimnasio, regalos…" maxLength={40} data-autofocus
        value={d.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} error={errores.nombre}
      />
      {/* Un gasto no puede pasar a ser un ingreso, así que al editar uno no hay nada que elegir. */}
      {c?.grupo !== "ingreso" && (
        <Grupo titulo="Tipo" error={errores.grupo}>
          <SegmentedControl
            fullWidth
            aria-label="Tipo"
            value={d.grupo}
            onChange={(v) => setD({ ...d, grupo: v as GrupoCategoria })}
            data={[
              { value: "gasto_variable", label: "Gasto variable" },
              { value: "gasto_fijo", label: "Gasto fijo" },
              ...(c ? [] : [{ value: "ingreso", label: "Ingreso" }]),
            ]}
          />
          {usos && d.grupo !== c.grupo && (
            <Text size="sm" mt="xs">
              Lo que ya tiene apuntado pasará a contar como {d.grupo === "gasto_fijo" ? "fijo" : "variable"}, también en los meses anteriores.
            </Text>
          )}
        </Grupo>
      )}
      {ingreso && (
        <Switch
          size="md"
          label="Es extraordinario"
          description={`Se enseña aparte y no cuenta en el ahorro.${usos ? " Si lo cambias, también cambian los meses anteriores." : ""}`}
          checked={d.extraordinaria}
          onChange={(e) => setD({ ...d, extraordinaria: e.currentTarget.checked })}
        />
      )}
      <Grupo titulo="Icono" error={errores.icono}>
        <div className={clases.iconos}>
          {CLAVES_ICONO.map((clave) => (
            <Opcion key={clave} grupo="icono" nombre={ICONOS_CATEGORIA[clave]} marcada={d.icono === clave} alMarcar={() => setD({ ...d, icono: clave })}>
              <IconoCategoria icono={clave} size={22} />
            </Opcion>
          ))}
        </div>
        {ingreso && d.icono === "intereses" && (
          <Text size="sm" c="dimmed" mt="xs">Con este icono, al apuntar se propone el apartado que recibe los intereses.</Text>
        )}
      </Grupo>
    </Formulario>
  );
}
