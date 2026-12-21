import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

const bundled = "/opt/pw-browsers/chromium";

/** Headless Chrome with software WebGL. Looks are real, frame rates are not. `CHROME_PATH` picks another browser. */
export const launch = () =>
  chromium.launch({
    executablePath: process.env.CHROME_PATH ?? (existsSync(bundled) ? bundled : undefined),
    channel: process.env.CHROME_PATH || existsSync(bundled) ? undefined : "chrome",
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
