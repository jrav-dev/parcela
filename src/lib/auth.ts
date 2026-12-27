import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { anonymous } from "better-auth/plugins";
import { db, schema } from "@/db";
import { crearCategorias, crearDemo } from "./datos-iniciales";
import { borrarDemosCaducadas, hayHuecoParaDemo } from "./demos";
import { emailPermitido } from "./permitidos";

const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret } = process.env;
export const hayGitHub = Boolean(clientId && clientSecret);

const esDemo = (u: Record<string, unknown>) => u.isAnonymous === true;

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  socialProviders: hayGitHub ? { github: { clientId: clientId!, clientSecret: clientSecret! } } : {},
  plugins: [anonymous({ generateName: () => "Visitante" })],
  // Dos meses sin volver a entrar; se renueva con el uso. Las demos caducan antes, en sesion.ts.
  session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
    customRules: { "/sign-in/anonymous": { window: 3600, max: 10 } },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (nuevo) => {
          if (esDemo(nuevo)) {
            await borrarDemosCaducadas(db);
            if (!(await hayHuecoParaDemo(db))) {
              throw new APIError("SERVICE_UNAVAILABLE", { code: "DEMOS_LLENAS", message: "No quedan demos libres" });
            }
          } else if (!emailPermitido(nuevo)) {
            throw new APIError("FORBIDDEN", { code: "NO_PERMITIDO", message: "Esta cuenta no tiene acceso" });
          }
        },
        after: async (nuevo) => {
          await db.transaction(async (tx) => {
            if (esDemo(nuevo)) await crearDemo(tx, nuevo.id);
            else await crearCategorias(tx, nuevo.id);
          });
        },
      },
    },
  },
});
