"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const {
  AGRICULTURAL_RISK_ASSESSMENT_VERSION,
  PARAMETER_DEFINITIONS,
  validateObservationId,
  validateAnalysis,
  assessSoilRisk,
  aggregateSoilRiskAssessments,
} = require("../services/agriculturalRiskAssessmentService");

// ============================================================
// Fixtures
// ============================================================

function createAnalysis(overrides = {}) {
  return {
    values: {
      pH: {
        value: 6.8,
        unit: "pH",
        classification: "Neutral",
      },
      nitrogen: {
        value: 300,
        unit: "kg/ha",
        classification: "Medium",
      },
      phosphorus: {
        value: 16,
        unit: "kg/ha",
        classification: "Medium",
      },
      potassium: {
        value: 220,
        unit: "kg/ha",
        classification: "Medium",
      },
      organicCarbon: {
        value: 0.72,
        unit: "%",
        classification: "Medium",
      },
      electricalConductivity: {
        value: 0.3,
        unit: "dS/m",
        classification: "Non-saline",
      },
      ...overrides,
    },
  };
}

// ============================================================
// Constants and validation
// ============================================================

test("assessment version and parameter definitions are stable", () => {
  assert.equal(AGRICULTURAL_RISK_ASSESSMENT_VERSION, "1.0");
  assert.equal(PARAMETER_DEFINITIONS.length, 6);
});

test("observation identifier is validated and normalized", () => {
  assert.equal(validateObservationId("  S-001  "), "S-001");

  assert.throws(
    () => validateObservationId(""),
    /observationId is required/,
  );
});

test("authoritative analysis structure is validated", () => {
  assert.equal(validateAnalysis(createAnalysis()), true);

  assert.throws(
    () => validateAnalysis(null),
    /authoritative soil analysis result/,
  );
});

// ============================================================
// Soil constraint assessment
// ============================================================

test("identifies acidic and alkaline soil indicators", () => {
  const acidic = assessSoilRisk(
    "S-001",
    createAnalysis({
      pH: {
        value: 5.5,
        unit: "pH",
        classification: "Acidic",
      },
    }),
  );

  const alkaline = assessSoilRisk(
    "S-002",
    createAnalysis({
      pH: {
        value: 8.1,
        unit: "pH",
        classification: "Alkaline",
      },
    }),
  );

  assert.equal(acidic.findings[0].category, "soil_acidity");
  assert.equal(alkaline.findings[0].category, "soil_alkalinity");
});

test("identifies low nutrient and organic carbon indicators", () => {
  const result = assessSoilRisk(
    "S-001",
    createAnalysis({
      nitrogen: {
        value: 190,
        unit: "kg/ha",
        classification: "Low",
      },
      phosphorus: {
        value: 8,
        unit: "kg/ha",
        classification: "Low",
      },
      potassium: {
        value: 100,
        unit: "kg/ha",
        classification: "Low",
      },
      organicCarbon: {
        value: 0.4,
        unit: "%",
        classification: "Low",
      },
    }),
  );

  assert.equal(result.findings.length, 4);
  assert.equal(
    result.findings.filter(
      (finding) => finding.category === "nutrient_deficiency",
    ).length,
    3,
  );
  assert.equal(result.findings[3].category, "low_organic_carbon");
});

test("identifies all three saline classifications", () => {
  const classifications = [
    "Very slightly saline",
    "Moderately saline",
    "Strongly saline",
  ];

  for (const classification of classifications) {
    const result = assessSoilRisk(
      "S-001",
      createAnalysis({
        electricalConductivity: {
          value: 0.9,
          unit: "dS/m",
          classification,
        },
      }),
    );

    const finding = result.findings.find(
      (item) => item.parameter === "electricalConductivity",
    );

    assert.ok(finding);
    assert.equal(finding.category, "soil_salinity");
    assert.equal(finding.classification, classification);
  }
});

test("recognized non-constraint classifications produce no findings", () => {
  const result = assessSoilRisk("S-001", createAnalysis());

  assert.equal(result.findings.length, 0);
  assert.equal(result.status, "available");
});

test("missing measurements are represented as unavailable", () => {
  const result = assessSoilRisk(
    "S-001",
    createAnalysis({
      pH: {
        value: null,
        unit: "pH",
        classification: null,
      },
    }),
  );

  assert.deepEqual(result.unavailableParameters, ["pH"]);
  assert.equal(result.findings.length, 0);
});

test("rejects unrecognized authoritative classifications", () => {
  assert.throws(
    () =>
      assessSoilRisk(
        "S-001",
        createAnalysis({
          pH: {
            value: 6.2,
            unit: "pH",
            classification: "Unknown",
          },
        }),
      ),
    /Invalid authoritative soil analysis classification: pH/,
  );
});

test("preserves authoritative measurement values and units", () => {
  const result = assessSoilRisk(
    "S-001",
    createAnalysis({
      nitrogen: {
        value: 215,
        unit: "kg/ha",
        classification: "Low",
      },
    }),
  );

  const finding = result.findings[0];

  assert.equal(finding.parameter, "nitrogen");
  assert.equal(finding.value, 215);
  assert.equal(finding.unit, "kg/ha");
  assert.equal(finding.classification, "Low");
  assert.equal(finding.observationId, "S-001");
});

// ============================================================
// Aggregation
// ============================================================

test("aggregates findings by category and observation", () => {
  const first = assessSoilRisk(
    "S-001",
    createAnalysis({
      pH: {
        value: 5.5,
        unit: "pH",
        classification: "Acidic",
      },
      nitrogen: {
        value: 190,
        unit: "kg/ha",
        classification: "Low",
      },
    }),
  );

  const second = assessSoilRisk(
    "S-002",
    createAnalysis({
      pH: {
        value: 8.1,
        unit: "pH",
        classification: "Alkaline",
      },
    }),
  );

  const result = aggregateSoilRiskAssessments([first, second]);

  assert.equal(result.type, "agricultural_risk_assessment");
  assert.equal(result.method, "classification_evidence");
  assert.equal(result.observationCount, 2);
  assert.equal(result.findingCount, 3);

  assert.equal(
    result.categorySummary.soil_acidity.affectedObservationCount,
    1,
  );
  assert.equal(
    result.categorySummary.soil_alkalinity.affectedObservationCount,
    1,
  );
  assert.equal(
    result.categorySummary.nutrient_deficiency.affectedObservationCount,
    1,
  );
});

test("aggregation rejects duplicate observation identifiers", () => {
  const first = assessSoilRisk("S-001", createAnalysis());
  const second = assessSoilRisk("S-001", createAnalysis());

  assert.throws(
    () => aggregateSoilRiskAssessments([first, second]),
    /Duplicate agricultural risk assessment observation/,
  );
});

test("rejects a value without its classification", () => {
  assert.throws(
    () =>
      assessSoilRisk(
        "S-001",
        createAnalysis({
          pH: {
            value: 5.5,
            unit: "pH",
            classification: null,
          },
        }),
      ),
    /Inconsistent authoritative soil analysis value: pH/,
  );
});

test("rejects a classification without its value", () => {
  assert.throws(
    () =>
      assessSoilRisk(
        "S-001",
        createAnalysis({
          pH: {
            value: null,
            unit: "pH",
            classification: "Acidic",
          },
        }),
      ),
    /Inconsistent authoritative soil analysis value: pH/,
  );
});