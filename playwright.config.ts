import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const BACKEND = "http://127.0.0.1:8100";
const DATABASE = join(tmpdir(), "undercover-e2e.db");

export default defineConfig({
  testDir: "e2e",
  outputDir: "e2e/test-results",
  reporter: "list",
  workers: 1,
  use: { baseURL: "http://localhost:5174" },
  webServer: [
    {
      command:
        "uv run -m backend.seed && uv run -m uvicorn backend.main:app --port 8100",
      url: `${BACKEND}/api/health`,
      env: { UNDERCOVER_DB: DATABASE },
      reuseExistingServer: false,
    },
    {
      command: "uv run -m uvicorn e2e.stub_service:app --port 8101",
      url: "http://127.0.0.1:8101/health",
      env: { BACKEND_URL: BACKEND },
      reuseExistingServer: false,
    },
    {
      command: "npx vite dashboard --port 5174 --strictPort",
      url: "http://localhost:5174",
      env: { BACKEND_URL: BACKEND },
      reuseExistingServer: false,
    },
  ],
});
