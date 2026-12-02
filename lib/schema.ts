import {
  pgTable,
  uuid,
  text,
  varchar,
  integer,
  timestamp,
  pgEnum,
  serial,
  real,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

/* ─── Existing MediFlow Enums ─── */
export const labStatusEnum = pgEnum("lab_status", [
  "pending",
  "completed",
  "cancelled",
]);

export const prescriptionStatusEnum = pgEnum("prescription_status", [
  "pending",
  "dispensed",
  "cancelled",
]);

export const otpCodeTypeEnum = pgEnum("otp_code_type", [
  "register",
  "reset",
]);

/* ─── Existing MediFlow Core Tables ─── */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: varchar("display_name", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 30 }).unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const otpCodes = pgTable("otp_codes", {
  id: serial("id").primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull(),
  code: varchar("code", { length: 6 }).notNull(),
  type: otpCodeTypeEnum("type").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  used: integer("used").default(0).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const patients = pgTable("patients", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  opdNumber: varchar("opd_number", { length: 50 }),
  age: varchar("age", { length: 10 }),
  phone: varchar("phone", { length: 30 }),
  town: varchar("town", { length: 100 }),
  gender: varchar("gender", { length: 20 }),
  dob: varchar("dob", { length: 20 }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const vitals = pgTable("vitals", {
  id: serial("id").primaryKey(),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" }),
  time: timestamp("time", { withTimezone: true }).defaultNow().notNull(),
  sys: integer("sys"),
  dia: integer("dia"),
  pulse: integer("pulse"),
  temperature: real("temperature"),
  respiratoryRate: integer("respiratory_rate"),
  weight: real("weight"),
  height: real("height"),
  bmi: real("bmi"),
  notes: text("notes"),
});

export const consultations = pgTable("consultations", {
  id: serial("id").primaryKey(),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" }),
  time: timestamp("time", { withTimezone: true }).defaultNow().notNull(),
  doctorId: varchar("doctor_id", { length: 200 }).notNull(),
  symptoms: text("symptoms"),
  diagnosis: text("diagnosis"),
  notes: text("notes"),
});

export const labInvestigations = pgTable("lab_investigations", {
  id: serial("id").primaryKey(),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" }),
  timeRequested: timestamp("time_requested", { withTimezone: true })
    .defaultNow()
    .notNull(),
  timeCompleted: timestamp("time_completed", { withTimezone: true }),
  requestedBy: varchar("requested_by", { length: 200 }).notNull(),
  testName: varchar("test_name", { length: 200 }).notNull(),
  status: labStatusEnum("status").default("pending").notNull(),
  result: text("result"),
  notes: text("notes"),
});

export const prescriptions = pgTable("prescriptions", {
  id: serial("id").primaryKey(),
  patientId: uuid("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" }),
  timePrescribed: timestamp("time_prescribed", { withTimezone: true })
    .defaultNow()
    .notNull(),
  timeDispensed: timestamp("time_dispensed", { withTimezone: true }),
  prescribedBy: varchar("prescribed_by", { length: 200 }).notNull(),
  medication: varchar("medication", { length: 300 }).notNull(),
  dosage: varchar("dosage", { length: 200 }).notNull(),
  instructions: text("instructions").notNull(),
  status: prescriptionStatusEnum("status").default("pending").notNull(),
});

/* ─── Control Plane Tables (Dashboard MediFlow) ─── */
export const rolePermissions = pgTable("role_permissions", {
  role: varchar("role", { length: 40 }).primaryKey(),
  label: varchar("label", { length: 100 }).notNull(),
  description: text("description"),
  allowedNavs: jsonb("allowed_navs").$type<string[]>().notNull(),
  allowedTabs: jsonb("allowed_tabs").$type<string[]>().notNull(),
  isSystem: boolean("is_system").default(false).notNull(),
  updatedBy: varchar("updated_by", { length: 200 }).default("System").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const staffProfiles = pgTable("staff_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 40 }).default("doctor").notNull(),
  status: varchar("status", { length: 30 }).default("active").notNull(),
  department: varchar("department", { length: 100 }).default("General OPD").notNull(),
  customNavs: jsonb("custom_navs").$type<string[] | null>(),
  customTabs: jsonb("custom_tabs").$type<string[] | null>(),
  notes: text("notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const clinicSettings = pgTable("clinic_settings", {
  id: varchar("id", { length: 32 }).primaryKey(),
  facilityName: varchar("facility_name", { length: 240 })
    .default("MEDIFLOW CLINIC — CLINICAL LABORATORY")
    .notNull(),
  address: varchar("address", { length: 240 })
    .default("MediFlow Medical Center")
    .notNull(),
  tel: varchar("tel", { length: 80 }).default("—").notNull(),
  email: varchar("email", { length: 160 })
    .default("lab@mediflow.clinic")
    .notNull(),
  website: varchar("website", { length: 160 })
    .default("www.mediflow.clinic")
    .notNull(),
  signedBy: varchar("signed_by", { length: 200 })
    .default("LABORATORY SCIENTIST")
    .notNull(),
  rank: varchar("rank", { length: 200 })
    .default("MEDICAL LABORATORY SCIENTIST")
    .notNull(),
  membership: varchar("membership", { length: 200 })
    .default("MEDIFLOW CLINIC SYSTEM")
    .notNull(),
  pinEnabled: boolean("pin_enabled").default(true).notNull(),
  pinCode: varchar("pin_code", { length: 32 }).default("MDF0011").notNull(),
  pinTimeoutMinutes: integer("pin_timeout_minutes").default(10).notNull(),
  lockedModules: jsonb("locked_modules")
    .$type<string[]>()
    .default(["patients", "consultations", "labs", "pharmacy", "records"])
    .notNull(),
  allowSelfRegistration: boolean("allow_self_registration")
    .default(true)
    .notNull(),
  maintenanceMode: boolean("maintenance_mode").default(false).notNull(),
  maintenanceMessage: text("maintenance_message")
    .default("Scheduled clinic system maintenance in progress.")
    .notNull(),
  updatedBy: varchar("updated_by", { length: 200 }).default("System").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  actorId: varchar("actor_id", { length: 100 }),
  actorName: varchar("actor_name", { length: 200 }).notNull(),
  action: varchar("action", { length: 100 }).notNull(),
  entityType: varchar("entity_type", { length: 60 }).notNull(),
  entityId: varchar("entity_id", { length: 120 }),
  summary: text("summary").notNull(),
  details: jsonb("details").$type<Record<string, unknown> | null>(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const customLabTests = pgTable("custom_lab_tests", {
  id: serial("id").primaryKey(),
  category: varchar("category", { length: 120 }).notNull(),
  testName: varchar("test_name", { length: 200 }).notNull(),
  defaultUnit: varchar("default_unit", { length: 40 }),
  defaultRef: varchar("default_ref", { length: 120 }),
  enabled: boolean("enabled").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/* ─── Relations ─── */
export const usersRelations = relations(users, ({ one }) => ({
  profile: one(staffProfiles, {
    fields: [users.id],
    references: [staffProfiles.userId],
  }),
}));

export const patientsRelations = relations(patients, ({ many }) => ({
  vitals: many(vitals),
  consultations: many(consultations),
  labInvestigations: many(labInvestigations),
  prescriptions: many(prescriptions),
}));

export const vitalsRelations = relations(vitals, ({ one }) => ({
  patient: one(patients, {
    fields: [vitals.patientId],
    references: [patients.id],
  }),
}));

export const consultationsRelations = relations(consultations, ({ one }) => ({
  patient: one(patients, {
    fields: [consultations.patientId],
    references: [patients.id],
  }),
}));

export const labInvestigationsRelations = relations(
  labInvestigations,
  ({ one }) => ({
    patient: one(patients, {
      fields: [labInvestigations.patientId],
      references: [patients.id],
    }),
  })
);

export const prescriptionsRelations = relations(prescriptions, ({ one }) => ({
  patient: one(patients, {
    fields: [prescriptions.patientId],
    references: [patients.id],
  }),
}));
