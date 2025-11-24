require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const routes = require("./api/routes");
const extractor = require("./core/extractor");
const db = require("./database/manager");
const logger = require("./utils/logger");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGINS?.split(",") || "*",
    methods: ["GET", "POST"],
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path} - ${req.ip}`);
  next();
});

// Root endpoint
app.get("/", (req, res) => {
  res.json({
    name: "WebOS Streamer Backend",
    version: "1.0.0",
    status: "running",
    endpoints: {
      health: "/api/health",
      extract: "POST /api/extract",
    },
  });
});

// API Routes
app.use("/api", routes);

// Global error handler
app.use((err, req, res, next) => {
  logger.error("Unhandled error:", err);

  res.status(err.status || 500).json({
    error: "Internal server error",
    message:
      process.env.NODE_ENV === "development"
        ? err.message
        : "Something went wrong",
  });
});

// Graceful shutdown
process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, closing gracefully...");
  await extractor.close();
  await db.close();
  process.exit(0);
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received, closing gracefully...");
  await extractor.close();
  await db.close();
  process.exit(0);
});

// Initialize and start server
async function start() {
  try {
    // Database'i initialize et
    await db.initialize();
    logger.success("Database initialized");

    // Extractor'ı initialize et
    await extractor.initialize();
    logger.success("Extractor initialized");

    // Server'ı başlat
    app.listen(PORT, "0.0.0.0", () => {
      logger.success(`🚀 Server running on port ${PORT}`);
      logger.info(`Environment: ${process.env.NODE_ENV || "development"}`);
      logger.info(`Health check: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

start();
