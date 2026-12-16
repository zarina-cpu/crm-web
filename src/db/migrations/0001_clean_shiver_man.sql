ALTER TABLE "requests" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "status" SET DEFAULT 'new'::text;--> statement-breakpoint
DROP TYPE "public"."request_status";--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('new', 'assigned', 'in_progress', 'done');--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "status" SET DEFAULT 'new'::"public"."request_status";--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "status" SET DATA TYPE "public"."request_status" USING "status"::"public"."request_status";--> statement-breakpoint
ALTER TABLE "requests" ALTER COLUMN "description" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "title";--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "priority";--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "address";--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "lat";--> statement-breakpoint
ALTER TABLE "requests" DROP COLUMN "lng";--> statement-breakpoint
DROP TYPE "public"."priority";