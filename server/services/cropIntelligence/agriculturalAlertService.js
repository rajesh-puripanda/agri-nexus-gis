"use strict";

// ============================================================
// Agricultural Alert Service
// Phase 10  Agricultural Decision Support
//
// Generates evidence-linked alerts from authoritative
// soil-analysis report classifications.
//
// This service does NOT:
//   - Reclassify laboratory measurements
//   - Calculate scientific thresholds
//   - Generate fertilizer or irrigation prescriptions
// ============================================================

const SERVICE_VERSION = "1.0.0";

const ALERT_RULES = Object.freeze([
  {
    parameter: "nitrogen",
    classification: "Low",
    alertType: "LOW_SOIL_NITROGEN",
    severity: "warning",
    message: "Soil nitrogen is classified as Low.",
  },
  {
    parameter: "phosphorus",
    classification: "Low",
    alertType: "LOW_SOIL_PHOSPHORUS",
    severity: "warning",
    message: "Soil phosphorus is classified as Low.",
  },
  {
    parameter: "potassium",
    classification: "Low",
    alertType: "LOW_SOIL_POTASSIUM",
    severity: "warning",
    message: "Soil potassium is classified as Low.",
  },
  {
    parameter: "organicCarbon",
    classification: "Low",
    alertType: "LOW_SOIL_ORGANIC_CARBON",
    severity: "warning",
    message: "Soil organic carbon is classified as Low.",
  },
  {
    parameter: "electricalConductivity",
    classification: "Moderately saline",
    alertType: "MODERATE_SOIL_SALINITY",
    severity: "warning",
    message: "Soil electrical conductivity is classified as Moderately saline.",
  },
  {
    parameter: "electricalConductivity",
    classification: "Strongly saline",
    alertType: "HIGH_SOIL_SALINITY",
    severity: "high",
    message: "Soil electrical conductivity is classified as Strongly saline.",
  },
]);

function generateAgriculturalAlerts(thematicAnalysis) {
  if (
    !thematicAnalysis ||
    !Array.isArray(thematicAnalysis.reports)
  ) {
    throw new Error(
      "Valid thematic analysis reports are required.",
    );
  }

  const alerts = [];

  for (const report of thematicAnalysis.reports) {
    const sample = report && report.sample;
    const values =
      report &&
      report.analysis &&
      report.analysis.values;

    if (!sample || !values) {
      continue;
    }

    for (const rule of ALERT_RULES) {
      const evidence = values[rule.parameter];

      if (
        !evidence ||
        evidence.value === null ||
        evidence.value === undefined ||
        !Number.isFinite(Number(evidence.value)) ||
        evidence.classification !== rule.classification
      ) {
        continue;
      }

      alerts.push({
        alertType: rule.alertType,
        severity: rule.severity,
        message: rule.message,

        evidence: {
          sampleId: sample.id ?? null,
          sampleCode: sample.sample_code ?? null,
          sampleDate: sample.sample_date ?? null,

          parameter: rule.parameter,
          measuredValue: Number(evidence.value),
          unit: evidence.unit ?? null,
          classification: evidence.classification,

          ruleVersion: SERVICE_VERSION,
        },
      });
    }
  }

  return {
    version: SERVICE_VERSION,
    generatedAt: new Date().toISOString(),
    count: alerts.length,
    alerts,
  };
}

module.exports = {
  SERVICE_VERSION,
  ALERT_RULES,
  generateAgriculturalAlerts,
};
