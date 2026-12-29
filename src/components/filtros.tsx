"use client";

import { ActionIcon, Button, CloseButton, Group, SegmentedControl, Select, TextInput } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { IconAdjustmentsHorizontal, IconSearch } from "@tabler/icons-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import type { Opciones } from "@/lib/consultas";
import clases from "./filtros.module.css";

const CLAVES = ["q", "tipo", "cuenta", "categoria"];

type Props = {
  opciones: Opciones;
  /** Año que se está viendo o al que pertenece el mes. */
  anio: number;
  /** Mes al que se vuelve desde un año o desde todos los meses. */
  mes: string;
};

export function Filtros({ opciones, anio, mes }: Props) {
  const router = useRouter();
  const ruta = usePathname();
  const sp = useSearchParams();
  const [texto, setTexto] = useState(sp.get("q") ?? "");
  const activos = CLAVES.filter((k) => k !== "q" && sp.get(k)).length;
  const alcance = sp.get("todo") === "1" ? "todo" : sp.get("anio") ? "anio" : "mes";
  const [abiertos, setAbiertos] = useState(activos > 0 || alcance !== "mes");
  const [cargando, navegar] = useTransition();

  function aplicar(cambios: Record<string, string | null>) {
    // Se lee la URL actual: puede haber cambiado desde que se programó la búsqueda.
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    p.delete("tandas");
    navegar(() => router.replace(p.size ? `${ruta}?${p}` : ruta, { scroll: false }));
  }
  const buscar = useDebouncedCallback((q: string) => aplicar({ q: q.trim() || null }), 300);

  const grupos = [
    { group: "Gastos variables", grupo: "gasto_variable" },
    { group: "Gastos fijos", grupo: "gasto_fijo" },
    { group: "Ingresos", grupo: "ingreso" },
  ].map(({ group, grupo }) => ({
    group,
    items: opciones.categorias.filter((c) => c.grupo === grupo).map((c) => ({ value: String(c.id), label: c.nombre })),
  }));

  return (
    <search aria-busy={cargando}>
      <Group gap="xs" wrap="nowrap">
        <TextInput
          flex={1}
          size="md"
          aria-label="Buscar movimientos"
          placeholder="Buscar"
          maxLength={60}
          leftSection={<IconSearch size={18} aria-hidden />}
          rightSection={
            texto && (
              <CloseButton
                aria-label="Borrar la búsqueda"
                onClick={() => {
                  setTexto("");
                  buscar.cancel();
                  aplicar({ q: null });
                }}
              />
            )
          }
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            buscar(e.target.value);
          }}
        />
        <ActionIcon
          hiddenFrom="xs"
          variant={activos ? "filled" : "default"}
          size={42}
          aria-label={activos ? `Filtros, ${activos} en uso` : "Filtros"}
          aria-expanded={abiertos}
          aria-controls="filtros"
          onClick={() => setAbiertos((v) => !v)}
        >
          <IconAdjustmentsHorizontal size={20} aria-hidden />
        </ActionIcon>
      </Group>
      <Group id="filtros" mt="sm" gap="sm" className={abiertos ? undefined : clases.recogidos}>
        <Select
          aria-label="Tipo"
          placeholder="Todos los tipos"
          clearable
          w={{ base: "100%", xs: 168 }}
          value={sp.get("tipo")}
          onChange={(v) => aplicar({ tipo: v })}
          data={[
            { value: "gasto", label: "Gastos" },
            { value: "ingreso", label: "Ingresos" },
            { value: "traspaso", label: "Traspasos" },
          ]}
        />
        <Select
          aria-label="Cuenta"
          placeholder="Todas las cuentas"
          clearable
          w={{ base: "100%", xs: 184 }}
          value={sp.get("cuenta")}
          onChange={(v) => aplicar({ cuenta: v })}
          data={opciones.cuentas.map((c) => ({ value: String(c.id), label: c.nombre }))}
        />
        <Select
          aria-label="Categoría"
          placeholder="Todas las categorías"
          clearable
          searchable
          nothingFoundMessage="Ninguna coincide"
          w={{ base: "100%", xs: 208 }}
          value={sp.get("categoria")}
          onChange={(v) => aplicar({ categoria: v })}
          data={[{ value: "ninguna", label: "Sin categoría" }, ...grupos]}
        />
        <SegmentedControl
          aria-label="Qué meses se ven"
          value={alcance}
          onChange={(v) => aplicar({ todo: v === "todo" ? "1" : null, anio: v === "anio" ? String(anio) : null, mes })}
          data={[
            { value: "mes", label: "Un mes" },
            { value: "anio", label: `Todo ${anio}` },
            { value: "todo", label: "Todos" },
          ]}
        />
        {CLAVES.some((k) => sp.get(k)) && (
          <Button
            variant="subtle"
            size="compact-md"
            onClick={() => {
              setTexto("");
              buscar.cancel();
              aplicar(Object.fromEntries(CLAVES.map((k) => [k, null])));
            }}
          >
            Quitar filtros
          </Button>
        )}
      </Group>
    </search>
  );
}
