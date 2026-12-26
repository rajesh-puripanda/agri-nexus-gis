
"use strict";

// ============================================================
// server/services/agriculturalRiskAssessmentIntegrationService.js
// ============================================================
//
// Evidence-based Agricultural Risk Assessment Integration
//
// Responsibility:
//   - Load soil observations from the repository
//   - Obtain authoritative soil analysis results
//   - Assess evidence-based soil constraint indicators
//   - Aggregate findings across observations
//
// Scientific authority:
//   soilAnalysisService.js
//
// IMPORTANT:
//   - No independent soil classifications
//   - No arbitrary risk weights or composite score
//   - No crop damage or yield diagnosis
//   - Missing measurements remain explicitly unavailable
//
// ============================================================

const {
  getAllSoilSamples,
} = require("../repositories/soilRepository");

const {
  analyzeSample,
} = require("./soilAnalysisService");

const {
  assessSoilRisk,
  aggregateSoilRiskAssessments,
} = require("./agriculturalRiskAssessmentService");

// ============================================================
// Constants
// ============================================================

const AGRICULTURAL_RISK_ASSESSMENT_INTEGRATION_VERSION =
  "1.0";

// ============================================================
// Observation identification
// ============================================================

function resolveObservationId(sample) {
  if (
    typeof sample.sample_code === "string" &&
    sample.sample_code.trim()
  ) {
    return sample.sample_code.trim();
  }

  if (
    sample.id === null ||
    sample.id === undefined ||
    String(sample.id).trim() === ""
  ) {
    throw new Error(
      "Agricultural risk assessment sample identifier is required",
    );
  }

  return String(sample.id);
}

// ============================================================
// Single observation assessment
// ============================================================

function assessSoilObservation(
  sample,
  analysisFunction = analyzeSample,
  assessmentFunction = assessSoilRisk,
) {
  if (
    !sample ||
    typeof sample !== "object" ||
    Array.isArray(sample)
  ) {
    throw new Error(
      "Agricultural risk assessment soil sample is required",
    );
  }

  if (typeof analysisFunction !== "function") {
    throw new Error(
      "Agricultural risk assessment analysis function is required",
    );
  }

  if (typeof assessmentFunction !== "function") {
    throw new Error(
      "Agricultural risk assessment function is required",
    );
  }

  const observationId =
    resolveObservationId(sample);

  const analysis =
    analysisFunction(sample);

  return assessmentFunction(
    observationId,
    analysis,
  );
}

// ============================================================
// Repository-backed assessment
// ============================================================

function buildAgriculturalRiskAssessmentForSamples(
  samples,
  dependencies = {},
) {
  if (!Array.isArray(samples)) {
    throw new Error(
      "Agricultural risk assessment samples must be an array",
    );
  }

  const analysisFunction =
    dependencies.analyzeSample ?? analyzeSample;

  const assessmentFunction =
    dependencies.assessSoilRisk ?? assessSoilRisk;

  const aggregationFunction =
    dependencies.aggregateSoilRiskAssessments ??
    aggregateSoilRiskAssessments;

  if (
    typeof analysisFunction !== "function" ||
    typeof assessmentFunction !== "function" ||
    typeof aggregationFunction !== "function"
  ) {
    throw new Error(
      "Agricultural risk assessment integration dependencies must be functions",
    );
  }

  const assessments = samples.map((sample) =>
    assessSoilObservation(
      sample,
      analysisFunction,
      assessmentFunction,
    ),
  );

  const result = aggregationFunction(assessments);

  return {
    ...result,
    integrationVersion:
      AGRICULTURAL_RISK_ASSESSMENT_INTEGRATION_VERSION,
  };
}

async function buildRepositoryAgriculturalRiskAssessment(
  dependencies = {},
) {
  const repositoryFunction =
    dependencies.getAllSoilSamples ?? getAllSoilSamples;

  const analysisFunction =
    dependencies.analyzeSample ?? analyzeSample;

  const assessmentFunction =
    dependencies.assessSoilRisk ?? assessSoilRisk;

  const aggregationFunction =
    dependencies.aggregateSoilRiskAssessments ??
    aggregateSoilRiskAssessments;

  if (
    typeof repositoryFunction !== "function" ||
    typeof analysisFunction !== "function" ||
    typeof assessmentFunction !== "function" ||
    typeof aggregationFunction !== "function"
  ) {
    throw new Error(
      "Agricultural risk assessment integration dependencies must be functions",
    );
  }

  const samples =
    await repositoryFunction();

  if (!Array.isArray(samples)) {
    throw new Error(
      "Agricultural risk assessment repository result must be an array",
    );
  }

  return buildAgriculturalRiskAssessmentForSamples(
    samples,
    {
      analyzeSample: analysisFunction,
      assessSoilRisk: assessmentFunction,
      aggregateSoilRiskAssessments: aggregationFunction,
    },
  );
}


// Exports
// ============================================================

module.exports = {
  AGRICULTURAL_RISK_ASSESSMENT_INTEGRATION_VERSION,
  resolveObservationId,
  assessSoilObservation,
  buildRepositoryAgriculturalRiskAssessment,
  buildAgriculturalRiskAssessmentForSamples,
};
