# 🖥️ Desktop Application

Built with **Electron 45 + electron-vite + electron-builder**: [architecture plan](../../docs/desktop/DESKTOP_PLAN.md),
[packaging](../../docs/desktop/PHASE_6.md),
[administration & policies](../../docs/desktop/ADMIN_GUIDE.md),
[CI & releases](../../docs/desktop/PHASE_8.md),
[stores & publication terms](../../docs/desktop/PHASE_9.md).

## 📌 Status: Implemented

The desktop client is implemented and packaged for release:

- **Renderer:** the web client built in desktop mode (`pnpm --filter frontend build:desktop`, `dist-desktop`) loaded inside a hardened `BrowserWindow` (`contextIsolation`, `sandbox`, strict CSP, Electron fuses).
- **Main process:** auto-updater (`electron-updater`), tray, native notifications, deep links and the `eternal://` protocol, global shortcuts/PTT, idle detection, display share, auto-launch, admin policies, OAuth, structured logging and Sentry telemetry.
- **Packaging:** NSIS, MSI, APPX, MSIX, DMG, ZIP, AppImage, DEB, RPM, Flatpak and Snap via `scripts/package.ts`.
- **CI/CD:** `.github/workflows/desktop.yml`, `desktop-stores.yml`, `desktop-store-checks.yml` and release asset publishing in `release.yml`.
- **Tests:** Vitest unit tests plus Playwright end-to-end coverage (`pnpm --filter @eternal/desktop e2e`).

Native desktop verification (physical machines, store review) continues per [PUBLICATION_BLOCKERS](../../docs/desktop/PUBLICATION_BLOCKERS.md).

## ⚖️ Historical Trade-off Evaluation: Electron vs. Tauri 2.0

Kept as the historical record of the runtime decision (Electron was selected):

| Evaluation Metric | Electron 34 + Vite | Tauri 2.0 (Rust + Webview2) | Recommendation & Notes |
| :--- | :--- | :--- | :--- |
| **Binary Bundle Size** | ~80 MB – 120 MB (Bundles Chromium + Node.js) | **~10 MB – 25 MB** (Uses OS Webview: Webview2 on Windows, WebKitGTK on Linux, WKWebView on macOS) | **Tauri 2.0** wins significantly on distribution footprint. |
| **Idle Memory Footprint** | ~120 MB – 200 MB RAM per instance | **~35 MB – 60 MB RAM** | **Tauri 2.0** provides 3–4x lower memory usage. |
| **Rust Native Synergy** | Requires NAPI-RS or C++ add-ons bridging Node.js | **Native Rust core** (Direct integration with `@social-network/native`, SIMD, and low-level WebRTC/audio) | **Tauri 2.0** aligns with existing native Rust packages in monorepo. |
| **WebRTC & Audio Capture** | First-class Chromium media engine & loopback audio capture | Dependent on platform webview capabilities and native Rust audio backends | **Electron** offers easier multi-track loopback audio / screen share. |
| **Ecosystem & Plugin Maturity** | 10+ years of mature enterprise deployment (Discord, Slack, VS Code) | Tauri 2.0 released late 2024 with cross-platform mobile/desktop plugins | **Electron** has mature enterprise desktop battle-testing. |
| **Build Time & Toolchain** | Pure JavaScript/Node build pipeline | Requires local Rust toolchain (`cargo`, `rustc`, OS webview dependencies) | **Electron** is faster to iterate without local C/Rust compilers. |

---

## 🚀 Shared Architecture

The desktop client consumes the unified shared packages:

- `@social-network/shared-contracts` — Zod schemas & API contracts
- `@social-network/shared-api-client` — TanStack Query & HTTP client
- `@social-network/shared-stores` — Global Zustand state (Auth, UI, Media, E2EE, Voice)
- `@social-network/shared-socket` — Real-time Socket.IO & WebRTC mesh signaling
- `@social-network/shared-crypto` — Pure WebCrypto E2EE with native credential storage
- `@social-network/shared-ui-primitives` — Design tokens, interfaces and helpers
