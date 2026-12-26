CREATE TYPE "public"."grupo_categoria" AS ENUM('ingreso', 'gasto_fijo', 'gasto_variable');--> statement-breakpoint
CREATE TYPE "public"."tipo_cuenta" AS ENUM('corriente', 'ahorro', 'efectivo', 'inversion');--> statement-breakpoint
CREATE TYPE "public"."tipo_movimiento" AS ENUM('ingreso', 'gasto_fijo', 'gasto_variable', 'gasto_ajeno', 'traspaso');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apartados" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"cuenta_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"objetivo_cent" integer,
	"recibe_intereses" boolean DEFAULT false NOT NULL,
	"cerrado" boolean DEFAULT false NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "apartados_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "apartados_cuenta_nombre" UNIQUE("user_id","cuenta_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "categorias" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"nombre" text NOT NULL,
	"grupo" "grupo_categoria" NOT NULL,
	"icono" text,
	"extraordinaria" boolean DEFAULT false NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "categorias_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "categorias_user_id_nombre_grupo" UNIQUE("user_id","nombre","grupo")
);
--> statement-breakpoint
CREATE TABLE "cuentas" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"nombre" text NOT NULL,
	"tipo" "tipo_cuenta" NOT NULL,
	"saldo_inicial_cent" integer DEFAULT 0 NOT NULL,
	"orden" integer DEFAULT 0 NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	CONSTRAINT "cuentas_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "cuentas_user_id_nombre" UNIQUE("user_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "movimientos" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"fecha" date NOT NULL,
	"periodo" text NOT NULL,
	"tipo" "tipo_movimiento" NOT NULL,
	"cuenta_id" integer NOT NULL,
	"cuenta_destino_id" integer,
	"categoria_id" integer,
	"apartado_id" integer,
	"importe_cent" integer NOT NULL,
	"descripcion" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "importe_positivo" CHECK ("movimientos"."importe_cent" > 0),
	CONSTRAINT "periodo_valido" CHECK ("movimientos"."periodo" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "traspaso_con_destino" CHECK (("movimientos"."tipo" = 'traspaso') = ("movimientos"."cuenta_destino_id" IS NOT NULL)),
	CONSTRAINT "traspaso_entre_distintas" CHECK ("movimientos"."cuenta_destino_id" IS DISTINCT FROM "movimientos"."cuenta_id")
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "reasignaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"fecha" date NOT NULL,
	"origen_id" integer,
	"destino_id" integer,
	"importe_cent" integer NOT NULL,
	"nota" text,
	CONSTRAINT "reasignacion_positiva" CHECK ("reasignaciones"."importe_cent" > 0),
	CONSTRAINT "reasignacion_distinta" CHECK ("reasignaciones"."origen_id" IS DISTINCT FROM "reasignaciones"."destino_id")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"is_anonymous" boolean DEFAULT false,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartados" ADD CONSTRAINT "apartados_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartados" ADD CONSTRAINT "apartados_cuenta_fk" FOREIGN KEY ("user_id","cuenta_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categorias" ADD CONSTRAINT "categorias_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas" ADD CONSTRAINT "cuentas_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_cuenta_fk" FOREIGN KEY ("user_id","cuenta_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_destino_fk" FOREIGN KEY ("user_id","cuenta_destino_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_categoria_fk" FOREIGN KEY ("user_id","categoria_id") REFERENCES "public"."categorias"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_apartado_fk" FOREIGN KEY ("user_id","apartado_id") REFERENCES "public"."apartados"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasignaciones" ADD CONSTRAINT "reasignaciones_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasignaciones" ADD CONSTRAINT "reasignaciones_origen_fk" FOREIGN KEY ("user_id","origen_id") REFERENCES "public"."apartados"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reasignaciones" ADD CONSTRAINT "reasignaciones_destino_fk" FOREIGN KEY ("user_id","destino_id") REFERENCES "public"."apartados"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "movimientos_user_periodo_idx" ON "movimientos" USING btree ("user_id","periodo");--> statement-breakpoint
CREATE INDEX "movimientos_user_fecha_idx" ON "movimientos" USING btree ("user_id","fecha");--> statement-breakpoint
CREATE INDEX "reasignaciones_user_idx" ON "reasignaciones" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_demo_idx" ON "user" USING btree ("is_anonymous","created_at");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");