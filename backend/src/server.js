require("dotenv").config();
const { assertSecureConfig } = require("./config/security");

assertSecureConfig();
require("./utils/monitoring").initMonitoring();

const app = require("./app");

const PORT = process.env.PORT || 4000;

const server = app.listen(PORT, () => {
  console.log(`Rooma API running on port ${PORT}`);
});

// Slow-client protection: drop connections that dribble headers/bodies.
server.headersTimeout = 20 * 1000;
server.requestTimeout = 60 * 1000;

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  require("./utils/monitoring").captureError(reason instanceof Error ? reason : new Error(String(reason)), { kind: "unhandledRejection" });
});

function shutdown(signal) {
  console.log(`${signal} received, closing server`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
