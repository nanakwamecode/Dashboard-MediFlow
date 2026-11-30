# Dashboard MediFlow — Master Control Tower

A comprehensive administrative and clinical control center for **MediFlow** (`c:\Users\USER\Documents\MEDIFLOW`), sharing the same Neon PostgreSQL database and Drizzle schema while adding dedicated governance tables (`staff_profiles`, `clinic_settings`, `audit_logs`, `custom_lab_tests`).

## Modules & Capabilities

- **Command Center (`/`)**: Real-time KPIs, 14-day clinical throughput chart, blood pressure risk breakdown, live Lab & Pharmacy action queues, vitals crisis alerts, and audit feed.
- **Patients Master Registry (`/patients` & `/patients/[id]`)**: Full patient CRUD, bulk delete, CSV export, and a 360° patient chart with BP trajectory chart and inline CRUD for Vitals, Consultations, Labs, and Prescriptions.
- **Vitals & Triage Surveillance (`/vitals`)**: Filter across BP Crisis, High BP, Elevated BP, Fever, and Pulse alerts; log, edit, delete, and export vitals.
- **Consultations & Encounters (`/consultations`)**: Create, edit, filter by attending clinician, and delete encounters.
- **Laboratory Command Center (`/labs`)**: Manage pending/completed/cancelled investigations, enter or override results, print official lab reports, and customize the lab test catalog.
- **Pharmacy & Dispensing (`/pharmacy`)**: Single and bulk dispense, cancel, edit, and issue prescriptions.
- **Staff Accounts & OTP Security (`/users`)**: Provision MediFlow staff accounts, assign roles/departments, suspend/activate accounts, reset passwords (`bcryptjs`), and monitor/purge SMS OTP codes.
- **Audit Trail & Clinical Records (`/audit`)**: Immutable governance audit trail and unified clinic-wide clinical event stream.
- **System Policy & Maintenance (`/settings`)**: Configure clinic/lab report letterhead, PinGate security policy, module locks, maintenance banner, full JSON backup export, and DB hygiene utilities.

## Running Locally

Configure `.env.local` (see `.env.example`), then run:

```bash
npm install
npm run dev
```

Runs on `http://localhost:3001` by default so it can operate alongside MediFlow (`http://localhost:3000`).
