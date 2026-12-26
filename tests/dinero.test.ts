import { expect, it } from "vitest";
import { formatConSigno, parseImporte } from "@/lib/dinero";
import { hoy, sumarMeses } from "@/lib/fechas";

it.each([
  ["12,50", 1250], ["12.50", 1250], ["1.385,11", 138511], ["1385", 138500], ["1.385", 138500], ["0,07", 7], ["20.000 €", 2000000],
])("lee %s", (texto, cent) => expect(parseImporte(texto)).toBe(cent));

it.each(["", "abc", "-5", "1,234", "12,5,0", "1.38,5"])("rechaza %s", (t) => expect(parseImporte(t)).toBeNull());

it("formatea con signo y separador de miles", () => {
  expect(formatConSigno(138511).replace(/\s/g, " ")).toBe("+1.385,11 €");
  expect(formatConSigno(-7).replace(/\s/g, " ")).toBe("−0,07 €");
});

it("usa el día de España y cambia de año al sumar meses", () => {
  expect(hoy(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  expect(sumarMeses("2026-01", -2)).toBe("2025-11");
});
