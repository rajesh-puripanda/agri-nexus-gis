"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");

const {
  AGRICULTURAL_RISK_ASSESSMENT_INTEGRATION_VERSION,
  resolveObservationId,
  assessSoilObservation,
  buildRepositoryAgriculturalRiskAssessment,
  buildAgriculturalRiskAssessmentForSamples,
} = require("../services/agriculturalRiskAssessmentIntegrationService");

const {
  aggregateSoilRiskAssessments,
} = require("../services/agriculturalRiskAssessmentService");

function createSample(overrides = {}) {
  return {
    id: 1,
    sample_code: "S-001",
    ...overrides,
  };
}

function createAnalysis() {
  return {
    values: {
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
        value: 0.4,
        unit: "%",
        classification: "Low",
      },
      electricalConductivity: {
        value: 0.3,
        unit: "dS/m",
        classification: "Non-saline",
      },
    },
  };
}

test("integration version is stable", () => {
  assert.equal(
    AGRICULTURAL_RISK_ASSESSMENT_INTEGRATION_VERSION,
    "1.0",
  );
});

test("resolveObservationId prefers trimmed sample code", () => {
  assert.equal(
    resolveObservationId(
      createSample({ sample_code: "  S-002  " }),
    ),
    "S-002",
  );
});

test("resolveObservationId falls back to repository ID", () => {
  assert.equal(
    resolveObservationId({
      id: 42,
      sample_code: "",
    }),
    "42",
  );
});

test("resolveObservationId rejects missing identifiers", () => {
  assert.throws(
    () => resolveObservationId({ sample_code: "" }),
    /sample identifier is required/,
  );
});

test("assessSoilObservation uses authoritative analysis", () => {
  let receivedSample;

  const result = assessSoilObservation(
    createSample(),
    (sample) => {
      receivedSample = sample;
      return createAnalysis();
    },
  );

  assert.equal(receivedSample.sample_code, "S-001");
  assert.equal(result.observationId, "S-001");
  assert.ok(result.findings.length > 0);
});

test("assessSoilObservation rejects invalid samples", () => {
  assert.throws(
    () => assessSoilObservation(null),
    /soil sample is required/,
  );
});

test("repository integration aggregates assessments", async () => {
  const result =
    await buildRepositoryAgriculturalRiskAssessment({
      getAllSoilSamples: async () => [
        createSample(),
        createSample({
          id: 2,
          sample_code: "S-002",
        }),
      ],
      analyzeSample: () => createAnalysis(),
    });

  assert.equal(result.integrationVersion, "1.0");
  assert.equal(result.observationCount, 2);
  assert.equal(result.findingCount, 6);
  assert.equal(result.type, "agricultural_risk_assessment");
});

test("repository integration handles an empty repository", async () => {
  const result =
    await buildRepositoryAgriculturalRiskAssessment({
      getAllSoilSamples: async () => [],
    });

  assert.equal(result.observationCount, 0);
  assert.equal(result.findingCount, 0);
  assert.deepEqual(result.findings, []);
});

test("repository integration rejects non-array results", async () => {
  await assert.rejects(
    () =>
      buildRepositoryAgriculturalRiskAssessment({
        getAllSoilSamples: async () => null,
      }),
    /repository result must be an array/,
  );
});

test("repository errors propagate", async () => {
  await assert.rejects(
    () =>
      buildRepositoryAgriculturalRiskAssessment({
        getAllSoilSamples: async () => {
          throw new Error("Repository failure");
        },
      }),
    /Repository failure/,
  );
});

test("aggregation rejects duplicate observation identifiers", async () => {
  await assert.rejects(
    () =>
      buildRepositoryAgriculturalRiskAssessment({
        getAllSoilSamples: async () => [
          createSample(),
          createSample({ id: 2 }),
        ],
        analyzeSample: () => createAnalysis(),
        aggregateSoilRiskAssessments,
      }),
    /Duplicate agricultural risk assessment observation/,
  );
});
// ============================================================
// Selected-sample integration
// ============================================================

test("sample integration assesses only the supplied samples", () => {
  const samples = [
    createSample(),
    createSample({
      id: 3,
      sample_code: "S-003",
    }),
  ];

  const analyzedSamples = [];

  const result =
    buildAgriculturalRiskAssessmentForSamples(
      samples,
      {
        analyzeSample: (sample) => {
          analyzedSamples.push(sample);
          return createAnalysis();
        },
      },
    );

  assert.deepEqual(analyzedSamples, samples);
  assert.equal(result.observationCount, 2);
  assert.equal(result.integrationVersion, "1.0");
});

test("sample integration rejects non-array input", () => {
  assert.throws(
    () =>
      buildAgriculturalRiskAssessmentForSamples(null),
    /samples must be an array/,
  );
});

test("sample integration rejects invalid dependencies", () => {
  assert.throws(
    () =>
      buildAgriculturalRiskAssessmentForSamples(
        [],
        {
          analyzeSample: "invalid",
        },
      ),
    /dependencies must be functions/,
  );
});

test("sample integration handles an empty sample array", () => {
  const result =
    buildAgriculturalRiskAssessmentForSamples([]);

  assert.equal(result.observationCount, 0);
  assert.equal(result.findingCount, 0);
  assert.deepEqual(result.findings, []);
  assert.equal(result.integrationVersion, "1.0");
});

test("sample integration propagates analysis errors", () => {
  assert.throws(
    () =>
      buildAgriculturalRiskAssessmentForSamples(
        [createSample()],
        {
          analyzeSample: () => {
            throw new Error("Analysis failure");
          },
        },
      ),
    /Analysis failure/,
  );
});

test("sample integration propagates aggregation errors", () => {
  assert.throws(
    () =>
      buildAgriculturalRiskAssessmentForSamples(
        [createSample()],
        {
          aggregateSoilRiskAssessments: () => {
            throw new Error("Aggregation failure");
          },
        },
      ),
    /Aggregation failure/,
  );
});
