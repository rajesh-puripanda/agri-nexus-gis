const express = require("express");
const path = require("path");
const dotenv = require("dotenv");

// ============================================================
// LOAD ENVIRONMENT
// ============================================================

dotenv.config();

// ============================================================
// DATABASE
// ============================================================

const { testDatabaseConnection } = require("./config/db");

// ============================================================
// ROUTES
// ============================================================

const soilRoutes = require("./routes/soilRoutes");
const soilAnalysisRoutes = require("./routes/soilAnalysisRoutes");
const temporalAnalysisRoutes = require("./routes/temporalAnalysisRoutes");
const interpolationRoutes = require("./routes/interpolationRoutes");
const fertilityZoningRoutes = require("./routes/fertilityZoningRoutes");
const spatialAnalysisRoutes = require("./routes/spatialAnalysisRoutes");
const historicalContextRoutes = require("./routes/historicalContextRoutes");
const historicalComparisonRoutes = require("./routes/historicalComparisonRoutes");
const historicalCandidateRoutes = require("./routes/historicalCandidateRoutes");
const analyticalReportRoutes = require("./routes/analyticalReportRoutes");
const rasterIndexWorkflowRoutes = require("./routes/rasterIndexWorkflowRoutes");
const multiSourceRasterIndexWorkflowRoutes = require("./routes/multiSourceRasterIndexWorkflowRoutes");
const rasterIndexBatchWorkflowRoutes = require("./routes/rasterIndexBatchWorkflowRoutes");
const remoteSensingIndexCatalogRoutes = require("./routes/remoteSensingIndexCatalogRoutes");
const rasterOutputRoutes = require("./routes/rasterOutputRoutes");
const ensureRasterIndexRoutes = require("./routes/ensureRasterIndexRoutes");

const sentinel2IndexProductionWorkflowRoutes =
    require("./routes/sentinel2IndexProductionWorkflowRoutes");

const sentinel2IndexAvailabilityRoutes =
    require("./routes/sentinel2IndexAvailabilityRoutes");

const cropConditionInterpretationRoutes =
    require("./routes/cropConditionInterpretationRoutes");

const sentinel2ObservationDiscoveryRoutes =
    require("./routes/sentinel2ObservationDiscoveryRoutes");

const sentinel2LocalObservationRoutes =
    require("./routes/sentinel2LocalObservationRoutes");

const rasterLayerConfigRoutes =
    require("./routes/rasterLayerConfigRoutes");

const vectorLayerConfigRoutes =
    require("./routes/vectorLayerConfigRoutes");

// ============================================================
// APPLICATION
// ============================================================

const app = express();

// Render assigns PORT dynamically.
// 3000 is used as the local development fallback.
const PORT = Number(process.env.PORT || 3000);

// ============================================================
// MIDDLEWARE
// ============================================================

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

// ============================================================
// STATIC FRONTEND
// ============================================================

app.use(express.static(path.join(__dirname, "..", "public")));

// ============================================================
// SOIL SAMPLE API
// ============================================================

app.use("/api/soil-samples", soilRoutes);

// ============================================================
// SOIL ANALYSIS API
// ============================================================

app.use("/api/soil-analysis/spatial", spatialAnalysisRoutes);

app.use(
    "/api/soil-analysis/historical-context",
    historicalContextRoutes
);

app.use(
    "/api/soil-analysis/historical",
    historicalComparisonRoutes
);

app.use(
    "/api/soil-analysis/historical/candidates",
    historicalCandidateRoutes
);

app.use("/api/soil-analysis", soilAnalysisRoutes);
app.use("/api/soil-analysis", temporalAnalysisRoutes);

// ============================================================
// SOIL INTERPOLATION API
// ============================================================

app.use("/api/soil-interpolation", interpolationRoutes);

// ============================================================
// SOIL FERTILITY ZONING API
// ============================================================

app.use(
    "/api/soil-fertility-zoning",
    fertilityZoningRoutes
);

// ============================================================
// INTEGRATED ANALYTICAL GIS REPORTING API
// ============================================================

app.use(
    "/api/reports",
    analyticalReportRoutes
);

// ============================================================
// REMOTE SENSING RASTER INDEX WORKFLOW API
// ============================================================

app.use(
    "/api/remote-sensing/raster",
    rasterIndexWorkflowRoutes
);

app.use(
    "/api/remote-sensing/raster",
    rasterIndexBatchWorkflowRoutes
);

app.use(
    "/api/remote-sensing/raster",
    multiSourceRasterIndexWorkflowRoutes
);

app.use(
    "/api/remote-sensing/raster",
    rasterOutputRoutes
);

app.use(
    "/api/remote-sensing/raster",
    ensureRasterIndexRoutes
);

app.use(
    "/api/remote-sensing/indices",
    remoteSensingIndexCatalogRoutes
);

// ============================================================
// SENTINEL-2 AND REMOTE SENSING APIs
// ============================================================

app.use(
    "/api/remote-sensing",
    sentinel2IndexProductionWorkflowRoutes
);

app.use(
    "/api/remote-sensing",
    sentinel2ObservationDiscoveryRoutes
);

app.use(
    "/api/remote-sensing",
    sentinel2LocalObservationRoutes
);

app.use(
    "/api/remote-sensing",
    sentinel2IndexAvailabilityRoutes
);

app.use(
    "/api/remote-sensing",
    cropConditionInterpretationRoutes
);

// ============================================================
// RASTER LAYER CONFIGURATION API
// ============================================================

app.use(
    "/api/raster-layers",
    rasterLayerConfigRoutes
);

// ============================================================
// VECTOR LAYER CONFIGURATION API
// ============================================================

app.use(
    "/api/vector-layers",
    vectorLayerConfigRoutes
);

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        application: "AgriNexus GIS",
        status: "running"
    });
});

// ============================================================
// API 404 HANDLER
// ============================================================

app.use("/api", (req, res) => {
    res.status(404).json({
        success: false,
        message: "API endpoint not found.",
        path: req.originalUrl
    });
});

// ============================================================
// START SERVER
// ============================================================

async function startServer() {

    console.log("");
    console.log("========================================");
    console.log(" AGRINEXUS GIS");
    console.log("========================================");

    try {

        console.log("Environment loaded");

        // Verify database before accepting requests.
        await testDatabaseConnection();

        // Render-compatible server binding.
        const server = app.listen(PORT, "0.0.0.0", () => {

            console.log("");
            console.log("========================================");
            console.log(" AgriNexus GIS Server Started");
            console.log("========================================");
            console.log("Port: " + PORT);
            console.log("Host: 0.0.0.0");
            console.log("");

            if (process.env.NODE_ENV !== "production") {
                console.log("Open: http://localhost:" + PORT);
            }

            console.log("");
            console.log("AgriNexus Sample API: /api/soil-samples");
            console.log("AgriNexus Analysis API: /api/soil-analysis");
            console.log("Spatial Analysis API: /api/soil-analysis/spatial");
            console.log("Historical Context API: /api/soil-analysis/historical-context");
            console.log("Historical Comparison API: /api/soil-analysis/historical");
            console.log("Historical Candidate API: /api/soil-analysis/historical/candidates");
            console.log("AgriNexus Interpolation API: /api/soil-interpolation");
            console.log("AgriNexus Fertility Zoning API: /api/soil-fertility-zoning");
            console.log("Analytical Reports API: /api/reports");
            console.log("Health Check: /api/health");

            console.log("");
            console.log("========================================");
        });

        // ====================================================
        // GRACEFUL SHUTDOWN
        // ====================================================

        const shutdown = (signal) => {

            console.log("");
            console.log(`${signal} received. Shutting down server...`);

            server.close(() => {
                console.log("HTTP server stopped.");
                process.exit(0);
            });
        };

        process.on("SIGINT", () => shutdown("SIGINT"));
        process.on("SIGTERM", () => shutdown("SIGTERM"));

    } catch (error) {

        console.error("");
        console.error("========================================");
        console.error(" SERVER STARTUP FAILED");
        console.error("========================================");

        console.error(error);

        process.exit(1);
    }
}

// ============================================================
// MODULE EXPORTS
// ============================================================

module.exports = {
    app,
    startServer
};

// ============================================================
// START
// ============================================================

if (require.main === module) {
    startServer();
}
