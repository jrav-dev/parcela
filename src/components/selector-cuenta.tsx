import Link from "next/link";
import clases from "./selector-cuenta.module.css";

/** Cambia de cuenta sin perder el mes que se está mirando. */
export function SelectorCuenta({ cuentas, actual, mes }: { cuentas: { id: number; nombre: string }[]; actual: number | null; mes: string | null }) {
  return (
    <nav aria-label="Cuenta" className={clases.lista}>
      {[{ id: null, nombre: "Todas" }, ...cuentas].map((c) => (
        <Link
          key={c.id ?? "todas"}
          href={`/cuentas/${c.id ?? "todas"}${mes ? `?mes=${mes}` : ""}`}
          className={clases.cuenta}
          aria-current={c.id === actual ? "page" : undefined}
        >
          {c.nombre}
        </Link>
      ))}
    </nav>
  );
}
