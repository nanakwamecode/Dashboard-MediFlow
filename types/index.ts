export interface Patient {
  id: string;
  name: string;
  opdNumber?: string | null;
  age?: string | null;
  phone?: string | null;
  town?: string | null;
  gender?: string | null;
  dob?: string | null;
  notes?: string | null;
  createdAt?: string;
  vitalsCount?: number;
  consultationsCount?: number;
  labsTotal?: number;
  pendingLabs?: number;
  prescriptionsTotal?: number;
  pendingPrescriptions?: number;
  latestVitals?: {
    sys: number | null;
    dia: number | null;
    pulse: number | null;
    time: string;
  } | null;
}

export interface VitalsRecord {
  id: number;
  patientId: string;
  time: string;
  sys?: number | null;
  dia?: number | null;
  pulse?: number | null;
  temperature?: number | null;
  respiratoryRate?: number | null;
  weight?: number | null;
  height?: number | null;
  bmi?: number | null;
  notes?: string | null;
  ptName?: string;
  ptOpd?: string | null;
}

export interface ConsultationRecord {
  id: number;
  patientId: string;
  time: string;
  doctorId: string;
  symptoms?: string | null;
  diagnosis?: string | null;
  notes?: string | null;
  ptName?: string;
  ptOpd?: string | null;
}

export type LabStatus = "pending" | "completed" | "cancelled";

export interface LabRecord {
  id: number;
  patientId: string;
  timeRequested: string;
  timeCompleted?: string | null;
  requestedBy: string;
  testName: string;
  status: LabStatus;
  result?: string | null;
  notes?: string | null;
  ptName?: string;
  ptOpd?: string | null;
  ptAge?: string | null;
  ptGender?: string | null;
}

export type PrescriptionStatus = "pending" | "dispensed" | "cancelled";

export interface PrescriptionRecord {
  id: number;
  patientId: string;
  timePrescribed: string;
  timeDispensed?: string | null;
  prescribedBy: string;
  medication: string;
  dosage: string;
  instructions: string;
  status: PrescriptionStatus;
  ptName?: string;
  ptOpd?: string | null;
}

export interface RolePermission {
  role: string;
  label: string;
  description?: string | null;
  allowedNavs: string[];
  allowedTabs: string[];
  isSystem: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  username: string;
  displayName: string;
  phone?: string | null;
  createdAt: string;
  role: string;
  status: "active" | "suspended";
  department: string;
  customNavs?: string[] | null;
  customTabs?: string[] | null;
  notes?: string | null;
  consultationsCount: number;
  labsRequestedCount: number;
  prescriptionsCount: number;
}

export interface OtpCodeRow {
  id: number;
  phone: string;
  code: string;
  type: "register" | "reset";
  expiresAt: string;
  used: number;
  createdAt: string;
}

export interface ClinicSettings {
  id: string;
  facilityName: string;
  address: string;
  tel: string;
  email: string;
  website: string;
  signedBy: string;
  rank: string;
  membership: string;
  pinEnabled: boolean;
  pinCode: string;
  pinTimeoutMinutes: number;
  lockedModules: string[];
  allowSelfRegistration: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string;
  updatedAt: string;
}

export interface AuditLogRow {
  id: number;
  actorId?: string | null;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  details?: Record<string, unknown> | null;
  createdAt: string;
}
