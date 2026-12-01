CREATE TABLE "permissions_table" (
	"id" uuid PRIMARY KEY UNIQUE,
	"resource" varchar(100) NOT NULL,
	"action" varchar(100) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "policies_with_permissions" (
	"policy_id" uuid,
	"permission_id" uuid,
	CONSTRAINT "policies_with_permissions_pkey" PRIMARY KEY("policy_id","permission_id")
);
--> statement-breakpoint
CREATE TABLE "policies_table" (
	"id" uuid PRIMARY KEY UNIQUE,
	"isolation_id" varchar(100) NOT NULL,
	"name" varchar(100) NOT NULL,
	"desc" varchar(500),
	"udpated_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles_with_policies" (
	"role_id" uuid,
	"policy_id" uuid,
	CONSTRAINT "roles_with_policies_pkey" PRIMARY KEY("role_id","policy_id")
);
--> statement-breakpoint
CREATE TABLE "roles_table" (
	"id" uuid PRIMARY KEY UNIQUE,
	"isolation_id" varchar(100) NOT NULL,
	"name" varchar(100) NOT NULL,
	"desc" varchar(500),
	"udpated_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users_with_policies" (
	"user_id" uuid,
	"policy_id" uuid,
	CONSTRAINT "users_with_policies_pkey" PRIMARY KEY("user_id","policy_id")
);
--> statement-breakpoint
CREATE TABLE "users_with_roles" (
	"user_id" uuid,
	"role_id" uuid,
	CONSTRAINT "users_with_roles_pkey" PRIMARY KEY("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users_table" (
	"id" uuid PRIMARY KEY UNIQUE,
	"name" varchar(200),
	"isolation" varchar(100) UNIQUE
);
--> statement-breakpoint
CREATE UNIQUE INDEX "uq_resource_action" ON "permissions_table" ("resource","action");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_policyname_isolate" ON "policies_table" ("isolation_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_rolename_isolate" ON "roles_table" ("isolation_id","name");--> statement-breakpoint
ALTER TABLE "policies_with_permissions" ADD CONSTRAINT "policies_with_permissions_policy_id_policies_table_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "policies_with_permissions" ADD CONSTRAINT "policies_with_permissions_VouBkwrQ4jZM_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "policies_table" ADD CONSTRAINT "policies_table_isolation_id_users_table_isolation_fkey" FOREIGN KEY ("isolation_id") REFERENCES "users_table"("isolation") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "roles_with_policies" ADD CONSTRAINT "roles_with_policies_role_id_roles_table_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "roles_with_policies" ADD CONSTRAINT "roles_with_policies_policy_id_policies_table_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "roles_table" ADD CONSTRAINT "roles_table_isolation_id_users_table_isolation_fkey" FOREIGN KEY ("isolation_id") REFERENCES "users_table"("isolation") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users_with_policies" ADD CONSTRAINT "users_with_policies_user_id_users_table_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users_with_policies" ADD CONSTRAINT "users_with_policies_policy_id_policies_table_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "policies_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users_with_roles" ADD CONSTRAINT "users_with_roles_user_id_users_table_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users_table"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "users_with_roles" ADD CONSTRAINT "users_with_roles_role_id_roles_table_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles_table"("id") ON DELETE CASCADE;