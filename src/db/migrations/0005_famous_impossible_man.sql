ALTER TABLE "employees" ADD COLUMN "tracked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "tracking_consent_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "employees_one_tracked_idx" ON "employees" USING btree ("tracked") WHERE "employees"."tracked";