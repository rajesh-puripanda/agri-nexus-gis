"use strict";

/* ============================================================
   AGRICULTURAL RISK WORKSPACE

   Uses the existing integrated analytical report.
   Does not introduce a separate assessment engine or API.
   ============================================================ */

(function () {
  const CATEGORY_LABELS = {
    soil_acidity: "Soil acidity",
    soil_alkalinity: "Soil alkalinity",
    nutrient_deficiency: "Nutrient deficiency",
    low_organic_carbon: "Low organic carbon",
    soil_salinity: "Soil salinity",
  };

  let initialized = false;

  function getElement(id) {
    return document.getElementById(id);
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined && text !== null) {
      element.textContent = String(text);
    }

    return element;
  }

  function showMessage(container, message, className) {
    container.replaceChildren(
      createElement(
        "p",
        className || "analysis-empty-state",
        message,
      ),
    );
  }

  function renderSummary(container, data) {
    const summary = data.categorySummary || {};
    const entries = Object.entries(summary);

    const heading = createElement(
      "h4",
      "",
      "Identified soil constraints",
    );

    container.appendChild(heading);

    if (entries.length === 0) {
      container.appendChild(
        createElement(
          "p",
          "analysis-empty-state",
          "No classified soil constraints were identified in the available assessment evidence. This does not establish that all soil conditions are suitable.",
        ),
      );

      return;
    }

    const list = createElement("ul", "risk-assessment-summary");

    entries.forEach(([category, item]) => {
      const label =
        CATEGORY_LABELS[category] || category;

      const count = Number(
        item && item.affectedObservationCount,
      ) || 0;

      const listItem = createElement(
        "li",
        "",
        `${label}: ${count} observation(s)`,
      );

      list.appendChild(listItem);
    });

    container.appendChild(list);
  }

  function renderFindings(container, findings) {
    container.appendChild(
      createElement("h4", "", "Assessment evidence"),
    );

    if (!Array.isArray(findings) || findings.length === 0) {
      container.appendChild(
        createElement(
          "p",
          "analysis-empty-state",
          "No individual constraint findings are available.",
        ),
      );

      return;
    }

    const list = createElement("div", "risk-assessment-findings");

    findings.forEach((finding) => {
      const article = createElement(
        "article",
        "crop-intelligence-section",
      );

      const category =
        CATEGORY_LABELS[finding.category] ||
        finding.category ||
        "Soil constraint";

      article.appendChild(
        createElement("h4", "", category),
      );

      article.appendChild(
        createElement(
          "p",
          "",
          `Observation: ${finding.observationId ?? "Unavailable"}`,
        ),
      );

      article.appendChild(
        createElement(
          "p",
          "",
          `Parameter: ${finding.parameter ?? "Unavailable"}`,
        ),
      );

      const measurement = [
        finding.value ?? "Unavailable",
        finding.unit || "",
      ].filter(Boolean).join(" ");

      article.appendChild(
        createElement(
          "p",
          "",
          `Measured value: ${measurement}`,
        ),
      );

      article.appendChild(
        createElement(
          "p",
          "",
          `Classification: ${finding.classification ?? "Unavailable"}`,
        ),
      );

      if (finding.evidence) {
        const evidenceText =
          typeof finding.evidence === "string"
            ? finding.evidence
            : JSON.stringify(finding.evidence);

        article.appendChild(
          createElement("p", "", `Evidence: ${evidenceText}`),
        );
      }

      list.appendChild(article);
    });

    container.appendChild(list);
  }

  function renderUnavailableCounts(container, counts) {
    const entries = Object.entries(counts || {}).filter(
      ([, count]) => Number(count) > 0,
    );

    if (entries.length === 0) {
      return;
    }

    container.appendChild(
      createElement("h4", "", "Unavailable observations"),
    );

    const list = createElement("ul", "");

    entries.forEach(([parameter, count]) => {
      list.appendChild(
        createElement(
          "li",
          "",
          `${parameter}: ${count} observation(s)`,
        ),
      );
    });

    container.appendChild(list);

    container.appendChild(
      createElement(
        "p",
        "analysis-empty-state",
        "Unavailable measurements are not interpreted as safe or free of constraints.",
      ),
    );
  }

  function renderAgriculturalRiskAssessment(report) {
    const summaryOutput = getElement(
      "agriculturalRiskAssessmentOutput",
    );

    const detailsOutput = getElement(
      "agriculturalRiskDetailsOutput",
    );

    if (!summaryOutput || !detailsOutput) {
      return;
    }

    summaryOutput.replaceChildren();
    detailsOutput.replaceChildren();

    function showBoth(message, className) {
      showMessage(summaryOutput, message, className);
      showMessage(detailsOutput, message, className);
    }

    if (!report || !report.sections) {
      showBoth(
        "Generate an integrated report to view agricultural risk assessment evidence.",
      );
      return;
    }

    const section =
      report.sections.agriculturalRiskAssessment;

    if (!section) {
      showBoth(
        "The integrated report does not contain an agricultural risk assessment section.",
      );
      return;
    }

    if (section.status === "error") {
      const message =
        section.error?.message ||
        "The agricultural risk assessment could not be generated.";

      showBoth(message, "analysis-error-state");
      return;
    }

    if (section.status !== "available" || !section.data) {
      showBoth(
        "Agricultural risk assessment evidence is unavailable.",
      );
      return;
    }

    const data = section.data;
    const context = report.analysisContext || {};

    // RIGHT RAIL: concise assessment summary.
    const scope = createElement(
      "div",
      "crop-intelligence-section",
    );

    scope.appendChild(
      createElement("h4", "", "Assessment scope"),
    );

    scope.appendChild(
      createElement(
        "p",
        "",
        `Observations assessed: ${Number(data.observationCount) || 0}`,
      ),
    );

    scope.appendChild(
      createElement(
        "p",
        "",
        `Report sample count: ${Number(context.sampleCount) || 0}`,
      ),
    );

    scope.appendChild(
      createElement(
        "p",
        "",
        `Identified findings: ${Number(data.findingCount) || 0}`,
      ),
    );

    scope.appendChild(
      createElement(
        "p",
        "",
        `Method: ${data.method || "Not specified"} | Version: ${data.version || "Not specified"}`,
      ),
    );

    summaryOutput.appendChild(scope);

    const summary = createElement(
      "div",
      "crop-intelligence-section",
    );

    renderSummary(summary, data);
    summaryOutput.appendChild(summary);

    // BOTTOM RAIL: individual evidence and limitations.
    const findings = createElement(
      "div",
      "crop-intelligence-section",
    );

    renderFindings(findings, data.findings);
    detailsOutput.appendChild(findings);

    const unavailable = createElement(
      "div",
      "crop-intelligence-section",
    );

    renderUnavailableCounts(
      unavailable,
      data.unavailableCounts,
    );

    if (unavailable.childElementCount > 0) {
      detailsOutput.appendChild(unavailable);
    }

    detailsOutput.appendChild(
      createElement(
        "p",
        "analysis-empty-state",
        "This assessment reports existing soil-analysis classifications and their evidence. It does not provide a crop-health diagnosis, yield prediction, or fertilizer or irrigation recommendation.",
      ),
    );
  }

  async function generateRiskAssessment() {
    const button = getElement(
      "generateAgriculturalRiskAssessment",
    );

    const output = getElement(
      "agriculturalRiskAssessmentOutput",
    );

    if (!button || !output) {
      return;
    }

    if (typeof window.generateIntegratedAnalyticalGISReport !== "function") {
      showMessage(
        output,
        "The integrated analytical report module is not available.",
        "analysis-error-state",
      );
      return;
    }

    if (window.isIntegratedReportRequestInProgress?.()) {
      showMessage(
        output,
        "An integrated report is already being generated. Wait for it to finish, then generate the assessment again.",
      );
      return;
    }

    button.disabled = true;

    showMessage(
      output,
      "Generating the integrated report and agricultural risk assessment...",
    );

    try {
      await window.generateIntegratedAnalyticalGISReport();

      const report =
        window.getIntegratedReportResult?.();

      if (report) {
        renderAgriculturalRiskAssessment(report);
      } else {
        showMessage(
          output,
          "The integrated report could not be generated. Check the report status for details.",
          "analysis-error-state",
        );
      }
    } catch (error) {
      console.error(
        "Agricultural risk workspace error:",
        error,
      );

      showMessage(
        output,
        "An unexpected error occurred while generating the assessment.",
        "analysis-error-state",
      );
    } finally {
      button.disabled = false;
    }
  }

  function openRiskTool() {
    const existingReport =
      window.getIntegratedReportResult?.();

    if (existingReport) {
      renderAgriculturalRiskAssessment(existingReport);
    }

    if (initialized) {
      return;
    }

    const button = getElement(
      "generateAgriculturalRiskAssessment",
    );

    if (button) {
      button.addEventListener(
        "click",
        generateRiskAssessment,
      );
    }

    initialized = true;
  }

  window.openRiskTool = openRiskTool;
  window.renderAgriculturalRiskAssessment =
    renderAgriculturalRiskAssessment;
})();
