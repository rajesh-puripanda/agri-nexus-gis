
"use strict";

// ============================================================
// server/services/agriculturalRiskAssessmentService.js
// ============================================================
//
// Agricultural Risk Assessment
//
// Responsibility:
//   - Identify evidence-based soil constraint indicators
//   - Preserve authoritative soil measurements and classifications
//   - Represent unavailable measurements explicitly
//   - Aggregate findings across soil observations
//
// Scientific authority:
//   soilAnalysisService.js
//
// IMPORTANT:
//   - No new soil classification thresholds
//   - No arbitrary risk weights or composite score
//   - No crop damage or yield diagnosis
//   - No fertilizer or irrigation recommendations
//
// ============================================================

const AGRICULTURAL_RISK_ASSESSMENT_VERSION = "1.0";

const PARAMETER_DEFINITIONS = Object.freeze([
  {
    key: "pH",
    validClassifications: ["Acidic", "Neutral", "Alkaline"],
    classifications: {
      Acidic: {
        category: "soil_acidity",
        evidence: "Soil pH is classified as Acidic.",
      },
      Alkaline: {
        category: "soil_alkalinity",
        evidence: "Soil pH is classified as Alkaline.",
      },
    },
  },
  {
    key: "nitrogen",
    validClassifications: ["Low", "Medium", "High"],
    classifications: {
      Low: {
        category: "nutrient_deficiency",
        evidence: "Nitrogen is classified as Low.",
      },
    },
  },
  {
    key: "phosphorus",
    validClassifications: ["Low", "Medium", "High", "Very High"],
    classifications: {
      Low: {
        category: "nutrient_deficiency",
        evidence: "Phosphorus is classified as Low.",
      },
    },
  },
  {
    key: "potassium",
    validClassifications: ["Low", "Medium", "High", "Very High"],
    classifications: {
      Low: {
        category: "nutrient_deficiency",
        evidence: "Potassium is classified as Low.",
      },
    },
  },
  {
    key: "organicCarbon",
    validClassifications: ["Low", "Medium", "High"],
    classifications: {
      Low: {
        category: "low_organic_carbon",
        evidence: "Organic carbon is classified as Low.",
      },
    },
  },
  {
    key: "electricalConductivity",
    validClassifications: [
      "Non-saline",
      "Very slightly saline",
      "Moderately saline",
      "Strongly saline",
    ],
    classifications: {
      "Very slightly saline": {
        category: "soil_salinity",
        evidence:
          "Electrical conductivity is classified as Very slightly saline. Sensitivity may vary by crop.",
      },
      "Moderately saline": {
        category: "soil_salinity",
        evidence:
          "Electrical conductivity is classified as Moderately saline. Salinity may constrain sensitive crops.",
      },
      "Strongly saline": {
        category: "soil_salinity",
        evidence:
          "Electrical conductivity is classified as Strongly saline. Salinity is a significant soil constraint indicator.",
      },
    },
  },
]);

const PARAMETER_ORDER = Object.freeze(
  PARAMETER_DEFINITIONS.map((definition) => definition.key),
);

function validateObservationId(observationId) {
  if (
    typeof observationId !== "string" ||
    !observationId.trim()
  ) {
    throw new Error(
      "Agricultural risk assessment observationId is required",
    );
  }

  return observationId.trim();
}

function validateAnalysis(analysis) {
  if (
    !analysis ||
    typeof analysis !== "object" ||
    !analysis.values ||
    typeof analysis.values !== "object" ||
    Array.isArray(analysis.values)
  ) {
    throw new Error(
      "Agricultural risk assessment requires an authoritative soil analysis result",
    );
  }

  return true;
}

function assessSoilRisk(observationId, analysis) {
  const normalizedObservationId =
    validateObservationId(observationId);

  validateAnalysis(analysis);

  const findings = [];
  const unavailableParameters = [];

  for (const definition of PARAMETER_DEFINITIONS) {
    const parameterValue =
      analysis.values[definition.key];

    if (!parameterValue) {
      unavailableParameters.push(definition.key);
      continue;
    }

    const hasValue =
      parameterValue.value !== null &&
      parameterValue.value !== undefined;

    const hasClassification =
      parameterValue.classification !== null &&
      parameterValue.classification !== undefined;

    if (!hasValue && !hasClassification) {
      unavailableParameters.push(definition.key);
      continue;
    }

    if (hasValue !== hasClassification) {
      throw new Error(
        `Inconsistent authoritative soil analysis value: ${definition.key}`,
      );
    }

    if (
      typeof parameterValue.value !== "number" ||
      !Number.isFinite(parameterValue.value) ||
      typeof parameterValue.unit !== "string" ||
      !parameterValue.unit.trim() ||
      typeof parameterValue.classification !== "string"
    ) {
      throw new Error(
        `Invalid authoritative soil analysis value: ${definition.key}`,
      );
    }

    if (
      !definition.validClassifications.includes(
        parameterValue.classification,
      )
    ) {
      throw new Error(
        `Invalid authoritative soil analysis classification: ${definition.key}`,
      );
    }

    const indicator =
      definition.classifications[
        parameterValue.classification
      ];

    if (!indicator) {
      continue;
    }

    findings.push({
      observationId: normalizedObservationId,
      parameter: definition.key,
      category: indicator.category,
      value: parameterValue.value,
      unit: parameterValue.unit,
      classification: parameterValue.classification,
      evidence: indicator.evidence,
    });
  }

  return {
    observationId: normalizedObservationId,
    assessmentVersion:
      AGRICULTURAL_RISK_ASSESSMENT_VERSION,
    status: "available",
    findings,
    unavailableParameters,
  };
}

function aggregateSoilRiskAssessments(assessments) {
  if (!Array.isArray(assessments)) {
    throw new Error(
      "Agricultural risk assessments must be an array",
    );
  }

  const observationIds = new Set();
  const findings = [];
  const unavailableCounts = Object.fromEntries(
    PARAMETER_ORDER.map((parameter) => [parameter, 0]),
  );

  for (const assessment of assessments) {
    if (
      !assessment ||
      typeof assessment !== "object" ||
      typeof assessment.observationId !== "string" ||
      !Array.isArray(assessment.findings) ||
      !Array.isArray(assessment.unavailableParameters)
    ) {
      throw new Error(
        "Invalid agricultural risk assessment entry",
      );
    }

    if (observationIds.has(assessment.observationId)) {
      throw new Error(
        `Duplicate agricultural risk assessment observation: ${assessment.observationId}`,
      );
    }

    observationIds.add(assessment.observationId);

    findings.push(...assessment.findings);

    for (const parameter of assessment.unavailableParameters) {
      if (
        Object.prototype.hasOwnProperty.call(
          unavailableCounts,
          parameter,
        )
      ) {
        unavailableCounts[parameter] += 1;
      }
    }
  }

  findings.sort((a, b) => {
    const observationOrder =
      a.observationId.localeCompare(b.observationId);

    if (observationOrder !== 0) {
      return observationOrder;
    }

    return (
      PARAMETER_ORDER.indexOf(a.parameter) -
      PARAMETER_ORDER.indexOf(b.parameter)
    );
  });

  const categorySummary = {};

  for (const finding of findings) {
    if (!categorySummary[finding.category]) {
      categorySummary[finding.category] = {
        affectedObservationCount: 0,
        observationIds: [],
      };
    }

    const summary = categorySummary[finding.category];

    if (!summary.observationIds.includes(finding.observationId)) {
      summary.observationIds.push(finding.observationId);
      summary.affectedObservationCount += 1;
    }
  }

  return {
    type: "agricultural_risk_assessment",
    version: AGRICULTURAL_RISK_ASSESSMENT_VERSION,
    method: "classification_evidence",
    observationCount: assessments.length,
    findingCount: findings.length,
    findings,
    categorySummary,
    unavailableCounts,
  };
}

module.exports = {
  AGRICULTURAL_RISK_ASSESSMENT_VERSION,
  PARAMETER_DEFINITIONS,
  validateObservationId,
  validateAnalysis,
  assessSoilRisk,
  aggregateSoilRiskAssessments,
};
