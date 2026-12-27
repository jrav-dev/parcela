import { describe, expect, it } from "vitest";
import { diaEnMes, siguiente, tocaEn, vencidas, type Ritmo } from "@/lib/calendario";

const mensual = (dia: number, desde: string): Ritmo => ({ frecuencia: "mensual", dia, desde });
const nada = new Set<string>();

describe("calendario", () => {
  it("en los meses cortos usa el último día", () => {
    expect(diaEnMes("2027-02", 31)).toBe("2027-02-28");
    expect(diaEnMes("2028-02", 30)).toBe("2028-02-29");
    expect(diaEnMes("2027-01", 31)).toBe("2027-01-31");
    expect(vencidas(mensual(31, "2027-01"), nada, "2027-04-30")).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("solo vence lo que ha llegado, desde su primer mes y sin resolver", () => {
    expect(vencidas(mensual(21, "2026-11"), nada, "2026-12-20")).toEqual(["2026-11-21"]);
    expect(vencidas(mensual(21, "2026-11"), new Set(["2026-11"]), "2026-12-21")).toEqual(["2026-12-21"]);
    expect(vencidas(mensual(5, "2027-01"), nada, "2026-12-27")).toEqual([]);
  });

  it("no recupera más de un año", () => {
    expect(vencidas(mensual(1, "2020-01"), nada, "2026-12-27")).toHaveLength(13);
  });

  it("los anuales tocan una vez al año, cruzando el cambio de año", () => {
    const r: Ritmo = { frecuencia: "anual", dia: 15, desde: "2026-03" };
    expect(tocaEn(r, "2027-03")).toBe(true);
    expect(tocaEn(r, "2027-04")).toBe(false);
    expect(siguiente(r, nada, "2026-12-27")).toBe("2027-03-15");
    expect(vencidas(r, new Set(["2026-03"]), "2026-12-27")).toEqual([]);
  });

  it("la siguiente salta los meses ya resueltos", () => {
    expect(siguiente(mensual(29, "2026-10"), nada, "2026-12-27")).toBe("2026-12-29");
    expect(siguiente(mensual(29, "2026-10"), new Set(["2026-12"]), "2026-12-27")).toBe("2027-01-29");
    expect(siguiente(mensual(5, "2027-03"), nada, "2026-12-27")).toBe("2027-03-05");
  });
});
