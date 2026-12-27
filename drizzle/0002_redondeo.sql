ALTER TABLE "cuentas" ADD COLUMN "redondeo_destino_id" integer;--> statement-breakpoint
ALTER TABLE "movimientos" ADD COLUMN "redondeo_de_id" integer;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_user_id_id" UNIQUE("user_id","id");--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_un_redondeo" UNIQUE("redondeo_de_id");--> statement-breakpoint
ALTER TABLE "cuentas" ADD CONSTRAINT "cuentas_redondeo_fk" FOREIGN KEY ("user_id","redondeo_destino_id") REFERENCES "public"."cuentas"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "movimientos_redondeo_fk" FOREIGN KEY ("user_id","redondeo_de_id") REFERENCES "public"."movimientos"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuentas" ADD CONSTRAINT "redondeo_a_otra_cuenta" CHECK ("cuentas"."redondeo_destino_id" IS DISTINCT FROM "cuentas"."id");--> statement-breakpoint
ALTER TABLE "movimientos" ADD CONSTRAINT "redondeo_es_traspaso" CHECK ("movimientos"."redondeo_de_id" IS NULL OR "movimientos"."tipo" = 'traspaso');
