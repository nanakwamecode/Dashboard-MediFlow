import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { DEFAULT_ROLE_DEFINITIONS } from "./permissions";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL environment variable is not set");
}

export const sql = neon(process.env.DATABASE_URL);
export const db = drizzle(sql, { schema });

let controlSchemaPromise: Promise<void> | null = null;

/**
 * Ensures MediFlow vitals columns and Control Plane tables exist safely
 * without altering any existing MediFlow table constraints.
 */
export async function ensureControlSchema(): Promise<void> {
  if (!controlSchemaPromise) {
    controlSchemaPromise = (async () => {
      try {
        await sql`ALTER TABLE vitals ADD COLUMN IF NOT EXISTS height REAL;`;
        await sql`ALTER TABLE vitals ADD COLUMN IF NOT EXISTS bmi REAL;`;

        await sql`
          CREATE TABLE IF NOT EXISTS role_permissions (
            role VARCHAR(40) PRIMARY KEY,
            label VARCHAR(100) NOT NULL,
            description TEXT,
            allowed_navs JSONB NOT NULL DEFAULT '[]'::jsonb,
            allowed_tabs JSONB NOT NULL DEFAULT '[]'::jsonb,
            is_system BOOLEAN NOT NULL DEFAULT FALSE,
            updated_by VARCHAR(200) NOT NULL DEFAULT 'System',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `;

        for (const def of DEFAULT_ROLE_DEFINITIONS) {
          await sql`
            INSERT INTO role_permissions (role, label, description, allowed_navs, allowed_tabs, is_system)
            VALUES (
              ${def.role},
              ${def.label},
              ${def.description},
              ${JSON.stringify(def.allowedNavs)}::jsonb,
              ${JSON.stringify(def.allowedTabs)}::jsonb,
              TRUE
            )
            ON CONFLICT (role) DO NOTHING;
          `;
        }

        await sql`
          CREATE TABLE IF NOT EXISTS staff_profiles (
            user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
            role VARCHAR(40) NOT NULL DEFAULT 'doctor',
            status VARCHAR(30) NOT NULL DEFAULT 'active',
            department VARCHAR(100) NOT NULL DEFAULT 'General OPD',
            custom_navs JSONB,
            custom_tabs JSONB,
            notes TEXT,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `;

        await sql`ALTER TABLE staff_profiles ADD COLUMN IF NOT EXISTS custom_navs JSONB;`;
        await sql`ALTER TABLE staff_profiles ADD COLUMN IF NOT EXISTS custom_tabs JSONB;`;

        await sql`
          CREATE TABLE IF NOT EXISTS clinic_settings (
            id VARCHAR(32) PRIMARY KEY,
            facility_name VARCHAR(240) NOT NULL DEFAULT 'MEDIFLOW CLINIC — CLINICAL LABORATORY',
            address VARCHAR(240) NOT NULL DEFAULT 'MediFlow Medical Center',
            tel VARCHAR(80) NOT NULL DEFAULT '—',
            email VARCHAR(160) NOT NULL DEFAULT 'lab@mediflow.clinic',
            website VARCHAR(160) NOT NULL DEFAULT 'www.mediflow.clinic',
            signed_by VARCHAR(200) NOT NULL DEFAULT 'LABORATORY SCIENTIST',
            rank VARCHAR(200) NOT NULL DEFAULT 'MEDICAL LABORATORY SCIENTIST',
            membership VARCHAR(200) NOT NULL DEFAULT 'MEDIFLOW CLINIC SYSTEM',
            pin_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            pin_code VARCHAR(32) NOT NULL DEFAULT 'MDF0011',
            pin_timeout_minutes INTEGER NOT NULL DEFAULT 10,
            locked_modules JSONB NOT NULL DEFAULT '["patients","consultations","labs","pharmacy","records"]'::jsonb,
            allow_self_registration BOOLEAN NOT NULL DEFAULT TRUE,
            maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
            maintenance_message TEXT NOT NULL DEFAULT 'Scheduled clinic system maintenance in progress.',
            updated_by VARCHAR(200) NOT NULL DEFAULT 'System',
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `;

        await sql`
          INSERT INTO clinic_settings (id)
          VALUES ('default')
          ON CONFLICT (id) DO NOTHING;
        `;

        await sql`
          CREATE TABLE IF NOT EXISTS audit_logs (
            id SERIAL PRIMARY KEY,
            actor_id VARCHAR(100),
            actor_name VARCHAR(200) NOT NULL,
            action VARCHAR(100) NOT NULL,
            entity_type VARCHAR(60) NOT NULL,
            entity_id VARCHAR(120),
            summary TEXT NOT NULL,
            details JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `;

        await sql`
          CREATE TABLE IF NOT EXISTS custom_lab_tests (
            id SERIAL PRIMARY KEY,
            category VARCHAR(120) NOT NULL,
            test_name VARCHAR(200) NOT NULL,
            default_unit VARCHAR(40),
            default_ref VARCHAR(120),
            enabled BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `;
      } catch (err) {
        controlSchemaPromise = null;
        console.error("Failed to ensure control schema:", err);
        throw err;
      }
    })();
  }
  return controlSchemaPromise;
}
