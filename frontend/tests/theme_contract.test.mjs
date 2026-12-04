import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

test("FLOXA Dual-Theme (Light View & Night View) Contracts", async (t) => {
  await t.test("1. theme.js defines storage key, event, and safe light fallback", () => {
    const themeSource = fs.readFileSync(path.join(frontendRoot, "lib/theme.js"), "utf8");
    assert.ok(themeSource.includes('THEME_STORAGE_KEY = "floxa_theme"'), "Must use floxa_theme storage key");
    assert.ok(themeSource.includes('THEME_EVENT = "floxa:theme-change"'), "Must dispatch floxa:theme-change");
    assert.ok(
      themeSource.includes('value === "night" || value === "dark" ? "night" : "light"'),
      "normalizeTheme must normalize dark/night -> night and default to light"
    );
  });

  await t.test("2. Root layout sets initial light theme and beforeInteractive pre-paint script", () => {
    const layoutSource = fs.readFileSync(path.join(frontendRoot, "app/layout.tsx"), "utf8");
    assert.ok(layoutSource.includes('data-theme="light"'), 'RootLayout must default to data-theme="light"');
    assert.ok(layoutSource.includes('strategy="beforeInteractive"'), "RootLayout must load pre-paint theme via next/script");
    assert.ok(layoutSource.includes("floxa_theme"), "RootLayout must read floxa_theme before hydration");
  });

  await t.test("3. Workspace, Toasts, and Client Portal integrate ThemeToggle and reactive theming", () => {
    const expectedFiles = [
      "app/ToastProvider.jsx",
      "components/common/FloxaHeader.jsx",
      "components/client-portal/ClientDashboard.jsx",
      "components/client-portal/ProfileScreen.jsx",
      "components/client-portal/DiscoveryFlow.jsx",
      "components/client-portal/DiscoveryReview.jsx",
      "components/client-portal/FontSelectionScreen.jsx",
    ];
    for (const relPath of expectedFiles) {
      const content = fs.readFileSync(path.join(frontendRoot, relPath), "utf8");
      const usesTheme = content.includes("ThemeToggle") || content.includes("useTheme");
      assert.ok(usesTheme, `${relPath} must wire ThemeToggle or useTheme`);
    }
  });

  await t.test("4. Stylesheets include both light and night theme rules", () => {
    const globalsCss = fs.readFileSync(path.join(frontendRoot, "app/globals.css"), "utf8");
    assert.ok(globalsCss.includes('html[data-theme="light"]'), "globals.css must define light theme tokens");
    assert.ok(globalsCss.includes('html[data-theme="night"]'), "globals.css must define night theme tokens");
    assert.ok(globalsCss.includes(".floxa-theme-toggle"), "globals.css must style .floxa-theme-toggle");

    for (const relCss of [
      "components/chat/WhatsAppChatView.css",
      "components/client-portal/ClientPortal.css",
      "components/client-portal/ClientPortalChatWidget.css",
      "components/client-portal/ClientPortalIntroModal.css",
      "components/client-portal/FontSelectionScreen.css",
      "components/dashboard/ConsultantTour.css",
    ]) {
      const css = fs.readFileSync(path.join(frontendRoot, relCss), "utf8");
      assert.ok(css.includes('html[data-theme="light"]'), `${relCss} must support Light View`);
    }
  });
});
