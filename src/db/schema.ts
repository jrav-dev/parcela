import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// ─── Acceso (tablas de Better Auth) ──────────────────────────────────────────

const creado = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const actualizado = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    isAnonymous: boolean("is_anonymous").default(false),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [index("user_demo_idx").on(t.isAnonymous, t.createdAt)],
);

const usuarioId = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: usuarioId(),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: usuarioId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: creado(),
    updatedAt: actualizado(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ─── Finanzas ────────────────────────────────────────────────────────────────
// - Los importes son céntimos enteros y siempre positivos: el signo lo da el tipo.
// - Las claves foráneas incluyen user_id, así que la propia base de datos impide
//   que una fila de un usuario apunte a una cuenta o categoría de otro.

export const tipoCuenta = pgEnum("tipo_cuenta", ["corriente", "ahorro", "efectivo", "inversion"]);
export const tipoMovimiento = pgEnum("tipo_movimiento", [
  "ingreso",
  "gasto_fijo",
  "gasto_variable",
  "gasto_ajeno",
  "traspaso",
]);
export const grupoCategoria = pgEnum("grupo_categoria", ["ingreso", "gasto_fijo", "gasto_variable"]);

export type TipoCuenta = (typeof tipoCuenta.enumValues)[number];
export type TipoMovimiento = (typeof tipoMovimiento.enumValues)[number];
export type GrupoCategoria = (typeof grupoCategoria.enumValues)[number];

export const cuentas = pgTable(
  "cuentas",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    nombre: text("nombre").notNull(),
    tipo: tipoCuenta("tipo").notNull(),
    saldoInicialCent: integer("saldo_inicial_cent").notNull().default(0),
    orden: integer("orden").notNull().default(0),
    activa: boolean("activa").notNull().default(true),
    // Cuenta a la que va el redondeo de cada gasto, si el banco lo hace.
    redondeoDestinoId: integer("redondeo_destino_id"),
  },
  (t) => [
    unique("cuentas_user_id_id").on(t.userId, t.id),
    unique("cuentas_user_id_nombre").on(t.userId, t.nombre),
    foreignKey({ name: "cuentas_redondeo_fk", columns: [t.userId, t.redondeoDestinoId], foreignColumns: [t.userId, t.id] }),
    check("redondeo_a_otra_cuenta", sql`${t.redondeoDestinoId} IS DISTINCT FROM ${t.id}`),
  ],
);

export const categorias = pgTable(
  "categorias",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    nombre: text("nombre").notNull(),
    grupo: grupoCategoria("grupo").notNull(),
    icono: text("icono"),
    // Los ingresos extraordinarios se muestran aparte y no cuentan en el ahorro neto.
    extraordinaria: boolean("extraordinaria").notNull().default(false),
    orden: integer("orden").notNull().default(0),
  },
  (t) => [
    unique("categorias_user_id_id").on(t.userId, t.id),
    unique("categorias_user_id_nombre_grupo").on(t.userId, t.nombre, t.grupo),
  ],
);

/** Dinero reservado para algo dentro de una cuenta. Lo que no está apartado es «libre». */
export const apartados = pgTable(
  "apartados",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    cuentaId: integer("cuenta_id").notNull(),
    nombre: text("nombre").notNull(),
    objetivoCent: integer("objetivo_cent"),
    recibeIntereses: boolean("recibe_intereses").notNull().default(false),
    cerrado: boolean("cerrado").notNull().default(false),
    orden: integer("orden").notNull().default(0),
  },
  (t) => [
    unique("apartados_user_id_id").on(t.userId, t.id),
    unique("apartados_cuenta_nombre").on(t.userId, t.cuentaId, t.nombre),
    foreignKey({
      name: "apartados_cuenta_fk",
      columns: [t.userId, t.cuentaId],
      foreignColumns: [cuentas.userId, cuentas.id],
    }),
  ],
);

export const movimientos = pgTable(
  "movimientos",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    fecha: date("fecha", { mode: "string" }).notNull(),
    // Mes en el que cuenta (YYYY-MM). Puede no ser el de la fecha: la nómina del 30.
    periodo: text("periodo").notNull(),
    tipo: tipoMovimiento("tipo").notNull(),
    cuentaId: integer("cuenta_id").notNull(),
    cuentaDestinoId: integer("cuenta_destino_id"),
    categoriaId: integer("categoria_id"),
    apartadoId: integer("apartado_id"),
    importeCent: integer("importe_cent").notNull(),
    descripcion: text("descripcion"),
    // En un traspaso de redondeo, el gasto del que sale: cambia y se borra con él.
    redondeoDeId: integer("redondeo_de_id"),
    createdAt: creado(),
  },
  (t) => [
    unique("movimientos_user_id_id").on(t.userId, t.id),
    unique("movimientos_un_redondeo").on(t.redondeoDeId),
    foreignKey({
      name: "movimientos_redondeo_fk",
      columns: [t.userId, t.redondeoDeId],
      foreignColumns: [t.userId, t.id],
    }).onDelete("cascade"),
    check("redondeo_es_traspaso", sql`${t.redondeoDeId} IS NULL OR ${t.tipo} = 'traspaso'`),
    index("movimientos_user_periodo_idx").on(t.userId, t.periodo),
    index("movimientos_user_fecha_idx").on(t.userId, t.fecha),
    foreignKey({
      name: "movimientos_cuenta_fk",
      columns: [t.userId, t.cuentaId],
      foreignColumns: [cuentas.userId, cuentas.id],
    }),
    foreignKey({
      name: "movimientos_destino_fk",
      columns: [t.userId, t.cuentaDestinoId],
      foreignColumns: [cuentas.userId, cuentas.id],
    }),
    foreignKey({
      name: "movimientos_categoria_fk",
      columns: [t.userId, t.categoriaId],
      foreignColumns: [categorias.userId, categorias.id],
    }),
    foreignKey({
      name: "movimientos_apartado_fk",
      columns: [t.userId, t.apartadoId],
      foreignColumns: [apartados.userId, apartados.id],
    }),
    check("importe_positivo", sql`${t.importeCent} > 0`),
    check("periodo_valido", sql`${t.periodo} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("traspaso_con_destino", sql`(${t.tipo} = 'traspaso') = (${t.cuentaDestinoId} IS NOT NULL)`),
    check("traspaso_entre_distintas", sql`${t.cuentaDestinoId} IS DISTINCT FROM ${t.cuentaId}`),
  ],
);

/** Mueve dinero entre apartados de una cuenta sin tocar el banco. Un extremo vacío es «libre». */
export const reasignaciones = pgTable(
  "reasignaciones",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    fecha: date("fecha", { mode: "string" }).notNull(),
    origenId: integer("origen_id"),
    destinoId: integer("destino_id"),
    importeCent: integer("importe_cent").notNull(),
    nota: text("nota"),
  },
  (t) => [
    index("reasignaciones_user_idx").on(t.userId),
    foreignKey({
      name: "reasignaciones_origen_fk",
      columns: [t.userId, t.origenId],
      foreignColumns: [apartados.userId, apartados.id],
    }),
    foreignKey({
      name: "reasignaciones_destino_fk",
      columns: [t.userId, t.destinoId],
      foreignColumns: [apartados.userId, apartados.id],
    }),
    check("reasignacion_positiva", sql`${t.importeCent} > 0`),
    check("reasignacion_distinta", sql`${t.origenId} IS DISTINCT FROM ${t.destinoId}`),
  ],
);

export const frecuencia = pgEnum("frecuencia", ["mensual", "anual"]);

/** Un movimiento que se repite. Cada vez que toca, se apunta solo o se pregunta. */
export const repetidos = pgTable(
  "repetidos",
  {
    id: serial("id").primaryKey(),
    userId: usuarioId(),
    tipo: tipoMovimiento("tipo").notNull(),
    cuentaId: integer("cuenta_id").notNull(),
    cuentaDestinoId: integer("cuenta_destino_id"),
    categoriaId: integer("categoria_id"),
    apartadoId: integer("apartado_id"),
    importeCent: integer("importe_cent").notNull(),
    descripcion: text("descripcion"),
    frecuencia: frecuencia("frecuencia").notNull(),
    // Día del mes. En los meses más cortos se usa el último.
    dia: integer("dia").notNull(),
    // Primer mes en el que toca. En los anuales marca también el mes del año.
    desde: text("desde").notNull(),
    // La nómina que llega el 30 puede contar en el mes siguiente.
    cuentaMesSiguiente: boolean("cuenta_mes_siguiente").notNull().default(false),
    automatico: boolean("automatico").notNull().default(false),
    pausado: boolean("pausado").notNull().default(false),
    createdAt: creado(),
  },
  (t) => [
    unique("repetidos_user_id_id").on(t.userId, t.id),
    foreignKey({ name: "repetidos_cuenta_fk", columns: [t.userId, t.cuentaId], foreignColumns: [cuentas.userId, cuentas.id] }),
    foreignKey({ name: "repetidos_destino_fk", columns: [t.userId, t.cuentaDestinoId], foreignColumns: [cuentas.userId, cuentas.id] }),
    foreignKey({ name: "repetidos_categoria_fk", columns: [t.userId, t.categoriaId], foreignColumns: [categorias.userId, categorias.id] }),
    foreignKey({ name: "repetidos_apartado_fk", columns: [t.userId, t.apartadoId], foreignColumns: [apartados.userId, apartados.id] }),
    check("repetido_importe_positivo", sql`${t.importeCent} > 0`),
    check("repetido_dia_valido", sql`${t.dia} BETWEEN 1 AND 31`),
    check("repetido_desde_valido", sql`${t.desde} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("repetido_traspaso_con_destino", sql`(${t.tipo} = 'traspaso') = (${t.cuentaDestinoId} IS NOT NULL)`),
    check("repetido_traspaso_entre_distintas", sql`${t.cuentaDestinoId} IS DISTINCT FROM ${t.cuentaId}`),
  ],
);

/**
 * Meses ya resueltos de cada repetido: apuntados u omitidos. La clave primaria impide
 * apuntar dos veces el mismo mes, y como no depende del movimiento, borrarlo no lo revive.
 */
export const repeticiones = pgTable(
  "repeticiones",
  {
    userId: usuarioId(),
    repetidoId: integer("repetido_id").notNull(),
    mes: text("mes").notNull(),
    omitida: boolean("omitida").notNull().default(false),
  },
  (t) => [
    primaryKey({ name: "repeticiones_pk", columns: [t.repetidoId, t.mes] }),
    index("repeticiones_user_idx").on(t.userId),
    foreignKey({
      name: "repeticiones_repetido_fk",
      columns: [t.userId, t.repetidoId],
      foreignColumns: [repetidos.userId, repetidos.id],
    }).onDelete("cascade"),
  ],
);
