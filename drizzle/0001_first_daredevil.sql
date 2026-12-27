CREATE TYPE "public"."frecuencia" AS ENUM('mensual', 'anual');--> statement-breakpoint
CREATE TABLE "repeticiones" (
	"user_id" text NOT NULL,
	"repetido_id" integer NOT NULL,
	"mes" text NOT NULL,
	"omitida" boolean DEFAULT false NOT NULL,
	CONSTRAINT "repeticiones_pk" PRIMARY KEY("repetido_id","mes")
);
--> statement-breakpoint
CREATE TABLE "repetidos" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"tipo" "tipo_movimiento" NOT NULL,
	"cuenta_id" integer NOT NULL,
	"cuenta_destino_id" integer,
	"categoria_id" integer,
	"apartado_id" integer,
	"importe_cent" integer NOT NULL,
	"descripcion" text,
	"frecuencia" "frecuencia" NOT NULL,
	"dia" integer NOT NULL,
	"desde" text NOT NULL,
	"cuenta_mes_siguiente" boolean DEFAULT false NOT NULL,
	"automatico" boolean DEFAULT false NOT NULL,
	"pausado" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "repetidos_user_id_id" UNIQUE("user_id","id"),
	CONSTRAINT "repetido_importe_positivo" CHECK ("repetidos"."importe_cent" > 0),
	CONSTRAINT "repetido_dia_valido" CHECK ("repetidos"."dia" BETWEEN 1 AND 31),
	CONSTRAINT "repetido_desde_valido" CHECK ("repetidos"."desde" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "repetido_traspaso_con_destino" CHECK (("repetidos"."tipo" = 'traspaso') = ("repetidos"."cuenta_destino_id" IS NOT NULL)),
	CONSTRAINT "repetido_traspaso_entre_distintas" CHECK ("repetidos"."cuenta_destino_id" IS DISTINCT FROM "repetidos"."cuenta_id")
);
--> statement-breakpoint
ALTER TABLE "repeticiones" ADD CONSTRAINT "repeticiones_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repeticiones" ADD CONSTRAINT "repeticiones_repetido_fk" FOREIGN KEY ("user_id","repetido_id") REFERENCES "public"."repetidos"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repetidos" ADD CONSTRAINT "repetidos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repetidos" ADD CONSTRAINT "repetidos_cuenta_fk" FOREIGN KEY ("user_id","cuenta_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repetidos" ADD CONSTRAINT "repetidos_destino_fk" FOREIGN KEY ("user_id","cuenta_destino_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repetidos" ADD CONSTRAINT "repetidos_categoria_fk" FOREIGN KEY ("user_id","categoria_id") REFERENCES "public"."categorias"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repetidos" ADD CONSTRAINT "repetidos_apartado_fk" FOREIGN KEY ("user_id","apartado_id") REFERENCES "public"."apartados"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "repeticiones_user_idx" ON "repeticiones" USING btree ("user_id");