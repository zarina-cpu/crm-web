CREATE TABLE "live_positions" (
	"employee_id" uuid PRIMARY KEY NOT NULL,
	"space" text NOT NULL,
	"x" double precision,
	"y" double precision,
	"lat" double precision,
	"lng" double precision,
	"source" text NOT NULL,
	"accuracy_m" real,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "live_positions" ADD CONSTRAINT "live_positions_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE no action;