CREATE TABLE "office_plan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"image" "bytea" NOT NULL,
	"mime" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "office_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"name" text,
	"x" real NOT NULL,
	"y" real NOT NULL,
	"w" real NOT NULL,
	"h" real NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workplaces" DROP COLUMN "zone";--> statement-breakpoint
ALTER TABLE "workplaces" DROP COLUMN "width";--> statement-breakpoint
ALTER TABLE "workplaces" DROP COLUMN "height";