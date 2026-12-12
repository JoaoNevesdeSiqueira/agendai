import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  timeout: 60000,
  use: {
    ...devices["Pixel 7"],
    browserName: "chromium",
    baseURL: process.env.WEB_ORIGIN || "http://127.0.0.1:5173",
    timezoneId: "Asia/Tokyo",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
});
