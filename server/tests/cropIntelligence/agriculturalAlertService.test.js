"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  SERVICE_VERSION,
  generateAgriculturalAlerts,
} = require("../../services/cropIntelligence/agriculturalAlertService");

function createReport(overrides = {}) {
  return {
    sample: {
      id: 101,
      sample_code: "SAMPLE-101",
      sample_date: "2026-09-08",
    },
    analysis: {
      values: {
        nitrogen: {
          value: 220,
          unit: "kg/ha",
          classification: "Low",
        },
        phosphorus: {
          value: 8,
          unit: "kg/ha",
          classification: "Low",
        },
        potassium: {
          value: 90,
          unit: "kg/ha",
          classification: "Low",
        },
        organicCarbon: {
          value: 0.3,
          unit: "%",
          classification: "Low",
        },
        electricalConductivity: {
          value: 1.2,
          unit: "dS/m",
          classification: "Moderately saline",
        },
        pH: {
          value: 5.8,
          unit: "pH",
          classification: "Acidic",
        },
      },
    },
    ...overrides,
  };
}

test("generates alerts from existing authoritative classifications", () => {
  const result = generateAgriculturalAlerts({
    reports: [createReport()],
  });

  assert.equal(result.count, 5);
  assert.deepEqual(
    result.alerts.map((alert) => alert.alertType),
    [
      "LOW_SOIL_NITROGEN",
      "LOW_SOIL_PHOSPHORUS",
      "LOW_SOIL_POTASSIUM",
      "LOW_SOIL_ORGANIC_CARBON",
      "MODERATE_SOIL_SALINITY",
    ],
  );
});

test("assigns high priority to strongly saline soil", () => {
  const report = createReport();

  report.analysis.values.electricalConductivity = {
    value: 1.8,
    unit: "dS/m",
    classification: "Strongly saline",
  };

  const result = generateAgriculturalAlerts({
    reports: [report],
  });

  const alert = result.alerts.find(
    (item) => item.alertType === "HIGH_SOIL_SALINITY",
  );

  assert.ok(alert);
  assert.equal(alert.severity, "high");
  assert.equal(alert.evidence.measuredValue, 1.8);
});

test("preserves sample and classification evidence", () => {
  const result = generateAgriculturalAlerts({
    reports: [createReport()],
  });

  const alert = result.alerts[0];

  assert.equal(alert.evidence.sampleId, 101);
  assert.equal(alert.evidence.sampleCode, "SAMPLE-101");
  assert.equal(alert.evidence.sampleDate, "2026-09-08");
  assert.equal(alert.evidence.classification, "Low");
  assert.equal(alert.evidence.unit, "kg/ha");
  assert.equal(alert.evidence.ruleVersion, SERVICE_VERSION);
});

test("does not generate alerts for missing evidence", () => {
  const report = createReport();

  report.analysis.values.nitrogen = {
    value: null,
    unit: "kg/ha",
    classification: null,
  };

  report.analysis.values.phosphorus = null;

  const result = generateAgriculturalAlerts({
    reports: [report],
  });

  assert.equal(result.count, 3);
});

test("does not generate alerts for unrelated classifications", () => {
  const report = createReport();

  for (const value of Object.values(report.analysis.values)) {
    value.classification = "Medium";
  }

  const result = generateAgriculturalAlerts({
    reports: [report],
  });

  assert.equal(result.count, 0);
  assert.deepEqual(result.alerts, []);
});

test("returns an empty result when there are no reports", () => {
  const result = generateAgriculturalAlerts({
    reports: [],
  });

  assert.equal(result.count, 0);
  assert.deepEqual(result.alerts, []);
});

test("rejects invalid thematic analysis input", () => {
  assert.throws(
    () => generateAgriculturalAlerts(null),
    /Valid thematic analysis reports are required/,
  );
});
