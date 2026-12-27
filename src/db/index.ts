import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** Cualquier Postgres con nuestro esquema: el real, una transacción o el de los tests. */
export type BaseDatos = PgDatabase<PgQueryResultHKT, typeof schema>;

// En desarrollo se reutiliza el pool entre recargas para no agotar conexiones.
const global_ = globalThis as unknown as { pool?: Pool };
const pool = global_.pool ?? new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
if (process.env.NODE_ENV !== "production") global_.pool = pool;
// En Vercel, cierra las conexiones ociosas antes de suspender la función. Fuera de Vercel no hace nada.
if (process.env.VERCEL) attachDatabasePool(pool);

export const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });
export { schema };
