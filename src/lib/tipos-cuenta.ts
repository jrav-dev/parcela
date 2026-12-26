import type { TipoCuenta } from "@/db/schema";

export const TIPOS_CUENTA: Record<TipoCuenta, string> = {
  corriente: "Corriente",
  ahorro: "Ahorro",
  efectivo: "Efectivo",
  inversion: "Inversión",
};
