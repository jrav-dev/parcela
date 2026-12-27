import { Text } from "@mantine/core";
import Link from "next/link";
import type { CSSProperties } from "react";
import { colorApartado } from "@/lib/colores";
import { formatEuros } from "@/lib/dinero";
import clases from "./banda.module.css";

export type CuentaBanda = {
  id: number;
  nombre: string;
  saldoCent: number;
  apartados: { id: number; nombre: string; saldoCent: number; color: number }[];
  libreCent: number;
};

const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;
const peso = (cent: number) => Math.max(cent, 0) / 100;

/**
 * Todo el dinero de un vistazo. La leyenda puede enlazar a cada apartado, dar solo
 * sus nombres (en el móvil, donde no caben en la banda) o limitarse a lo libre.
 */
export function Banda({ cuentas, leyenda }: { cuentas: CuentaBanda[]; leyenda: "enlaces" | "nombres" | "libre" }) {
  const enlaces = leyenda === "enlaces";
  const mayor = Math.max(...cuentas.map((c) => c.saldoCent), 1);
  const total = cuentas.reduce((t, c) => t + Math.max(c.saldoCent, 0), 0) || 1;
  return (
    <ul className={`lista ${clases.banda}`}>
      {cuentas.map((c) => (
        <li
          key={c.id}
          className={`${clases.cuenta} ${c.apartados.length ? clases["con-apartados"] : ""}`}
          style={vars({ "--peso": peso(c.saldoCent), "--parte": Math.max(c.saldoCent, 0) / total, "--ancho": `${(Math.max(c.saldoCent, 0) / mayor) * 100}%` })}
        >
          <div className={clases.rotulo}>
            {enlaces ? <Link href={`/cuentas/${c.id}`} className={clases.nombre}>{c.nombre}</Link> : <span>{c.nombre}</span>}
            <Text span fw={650} className="cifra" c={c.saldoCent < 0 ? "red" : undefined}>
              {formatEuros(c.saldoCent)}
            </Text>
          </div>
          <div className={clases.tramos}>
            {c.apartados.filter((a) => a.saldoCent > 0).map((a) => {
              const { fondo, texto } = colorApartado(a.color);
              const props = {
                className: clases.tramo,
                style: vars({ "--peso": peso(a.saldoCent), "--fondo-tramo": fondo, "--texto-tramo": texto }),
                title: `${a.nombre}: ${formatEuros(a.saldoCent)}`,
              };
              return enlaces ? (
                <Link key={a.id} href={`/apartados/${a.id}`} tabIndex={-1} aria-hidden {...props}>
                  <Interior nombre={a.nombre} cent={a.saldoCent} />
                </Link>
              ) : (
                <div key={a.id} {...props}>
                  <Interior nombre={a.nombre} cent={a.saldoCent} />
                </div>
              );
            })}
            {c.libreCent > 0 && <div
              className={clases.tramo}
              style={vars({ "--peso": peso(c.libreCent) })}
              title={c.apartados.length ? `Libre: ${formatEuros(c.libreCent)}` : undefined}
            >
              {c.apartados.length > 0 && <Interior nombre="Libre" cent={c.libreCent} />}
            </div>}
          </div>
          {c.apartados.length > 0 && (
            <ul className={`lista ${clases.leyenda} ${enlaces ? "" : clases["solo-movil"]}`}>
              {leyenda !== "libre" &&
                c.apartados.map((a) => {
                  const entrada = <Entrada nombre={a.nombre} cent={a.saldoCent} color={colorApartado(a.color).fondo} />;
                  return (
                    <li key={a.id}>
                      {enlaces ? (
                        <Link href={`/apartados/${a.id}`} className={clases.entrada}>{entrada}</Link>
                      ) : (
                        <span className={clases.entrada}>{entrada}</span>
                      )}
                    </li>
                  );
                })}
              <li>
                <span className={clases.entrada}>
                  <Entrada nombre="Libre" cent={c.libreCent} color="var(--neutro)" />
                </span>
              </li>
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function Interior({ nombre, cent }: { nombre: string; cent: number }) {
  return (
    <span className={clases.interior}>
      <span>{nombre}</span>
      <span className="cifra">{formatEuros(cent)}</span>
    </span>
  );
}

function Entrada({ nombre, cent, color }: { nombre: string; cent: number; color: string }) {
  return (
    <>
      <span className={clases.muestra} style={{ background: color }} aria-hidden />
      {nombre}
      <Text span inherit c="dimmed" className={`cifra ${clases["cifra-leyenda"]}`}>{formatEuros(cent)}</Text>
    </>
  );
}
