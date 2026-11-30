import type { ClinicSettings, LabRecord } from "@/types";

function esc(raw?: string | null): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function openPrintableLabReport(
  labs: LabRecord[],
  patient: {
    name: string;
    opdNumber?: string | null;
    age?: string | null;
    gender?: string | null;
  },
  settings?: Partial<ClinicSettings> | null
) {
  if (labs.length === 0) return;

  const facilityName =
    settings?.facilityName || "MEDIFLOW CLINIC — CLINICAL LABORATORY";
  const address = settings?.address || "MediFlow Medical Center";
  const tel = settings?.tel || "—";
  const email = settings?.email || "lab@mediflow.clinic";
  const website = settings?.website || "www.mediflow.clinic";
  const signedBy = settings?.signedBy || "LABORATORY SCIENTIST";
  const rank = settings?.rank || "MEDICAL LABORATORY SCIENTIST";

  const rowsHtml = labs
    .map(
      (lab) => `
      <section class="lab-block">
        <div class="lab-title">
          <span>INVESTIGATION: ${esc(lab.testName.toUpperCase())}</span>
          <span>LAB NO: ${String(lab.id).padStart(4, "0")} · ${esc(lab.status.toUpperCase())}</span>
        </div>
        <div class="lab-meta">
          Requested: ${new Date(lab.timeRequested).toLocaleString("en-GB")} ·
          Ordered By: ${esc(lab.requestedBy)}
          ${lab.timeCompleted ? ` · Completed: ${new Date(lab.timeCompleted).toLocaleString("en-GB")}` : ""}
        </div>
        <pre class="lab-result">${esc(lab.result || "No result entered.")}</pre>
      </section>
    `
    )
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>MediFlow Lab Report — ${esc(patient.name)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Georgia, "Times New Roman", serif; background: #eaedf1; color: #111; padding: 20px; font-size: 12px; }
    .toolbar { max-width: 210mm; margin: 0 auto 14px; background: #1c1917; color: #fff; padding: 10px 16px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; font-family: system-ui, sans-serif; }
    .btn { background: #c8392b; color: #fff; border: none; border-radius: 6px; padding: 8px 14px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .page { max-width: 210mm; min-height: 270mm; margin: 0 auto; background: #fff; padding: 16mm; box-shadow: 0 4px 20px rgba(0,0,0,0.12); display: flex; flex-direction: column; }
    .head { border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 8px; display: flex; justify-content: space-between; align-items: flex-end; }
    .facility { font-size: 18px; font-weight: 700; letter-spacing: 0.03em; }
    .contact { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 20px; font-family: system-ui, sans-serif; font-size: 10.5px; margin-bottom: 12px; }
    .banner { text-align: center; font-size: 14px; font-weight: 700; color: #9b1c1c; text-decoration: underline; margin: 6px 0 14px; letter-spacing: 0.05em; }
    .pt-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 18px; padding: 8px 10px; background: #faf8f5; border: 1px solid #d4d4d4; font-family: system-ui, sans-serif; font-size: 11px; margin-bottom: 16px; }
    .lab-block { margin-bottom: 14px; border: 1px solid #d4d4d4; padding: 10px 12px; }
    .lab-title { display: flex; justify-content: space-between; font-family: system-ui, sans-serif; font-size: 11px; font-weight: 700; border-bottom: 1px solid #111; padding-bottom: 4px; margin-bottom: 6px; }
    .lab-meta { font-family: system-ui, sans-serif; font-size: 10px; color: #555; margin-bottom: 8px; }
    .lab-result { font-family: "Courier New", monospace; font-size: 11px; white-space: pre-wrap; line-height: 1.45; }
    .footer { margin-top: auto; padding-top: 18px; border-top: 1px dashed #666; display: flex; justify-content: space-between; font-family: system-ui, sans-serif; font-size: 11px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .page { box-shadow: none; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>MediFlow Official Laboratory Report Preview</span>
    <button class="btn" onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="page">
    <div class="head">
      <div class="facility">${esc(facilityName)}</div>
    </div>
    <div class="contact">
      <div><strong>Address:</strong> ${esc(address)}</div>
      <div><strong>Email:</strong> ${esc(email)}</div>
      <div><strong>Tel:</strong> ${esc(tel)}</div>
      <div><strong>Website:</strong> ${esc(website)}</div>
    </div>
    <div class="banner">MEDICAL LABORATORY REPORT</div>
    <div class="pt-grid">
      <div><strong>PATIENT NAME:</strong> ${esc(patient.name.toUpperCase())}</div>
      <div><strong>OPD NUMBER:</strong> ${esc(patient.opdNumber || "—")}</div>
      <div><strong>AGE:</strong> ${esc(patient.age || "—")}</div>
      <div><strong>GENDER:</strong> ${esc(patient.gender || "—")}</div>
    </div>
    ${rowsHtml}
    <div class="footer">
      <div>
        <div><strong>SIGNED BY:</strong> ${esc(signedBy)}</div>
        <div>${esc(rank)}</div>
      </div>
      <div>Generated via MediFlow Control Tower · ${new Date().toLocaleDateString("en-GB")}</div>
    </div>
  </div>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  }
}
