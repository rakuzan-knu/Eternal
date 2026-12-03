# Accessibility

Eternal is built for people to connect, share posts, join communities, and communicate in real time across web, desktop, and mobile. Everyone should be able to use Eternal and contribute to it, regardless of disability, assistive technology, input method, or device.

If you are reading this because something in Eternal got in your way, we want to know about it and fix it. This document explains what we prioritize, what we expect from contributors, how to report an accessibility barrier, what environments we support and test, and where we still have known gaps.

---

## Priorities

We work toward **WCAG 2.2 Level AA** as an aspirational target across our web, desktop, and mobile clients. This is a goal we actively build and test toward—not a formal conformance claim or third-party certification. Automated readability and keyboard checks currently cover core web flows (Feed, Profile, Messenger, and shared UI controls), not every screen or native client state.

We focus our accessibility work on five practical outcomes:

- **Keyboard-first interaction:** People who navigate without a mouse should be able to reach every control, see where focus is, operate dialogs, menus, tabs, and forms cleanly, and return to their previous place when closing an overlay.
- **Clear meaning for screen readers:** Actions use buttons, routes use links, form fields connect to their labels and error messages, and dynamic updates (such as offline status or validation errors) announce themselves without stealing focus.
- **Readable text and flexible layout:** Text, timestamps, metadata, and controls should maintain readable contrast, remain usable when text is enlarged (up to 200%) or viewed on narrow screens, and avoid clipping or overlapping content.
- **Respect for motion preferences:** People who turn on "Reduce motion" in their operating system should get immediate transitions, static chat backgrounds, and no unnecessary animations or haptics.
- **Multilingual and clear content:** The web client supports 16 locales (including Ukrainian, English, German, Spanish, French, Italian, Hungarian, Dutch, Polish, Portuguese, Turkish, Japanese, Korean, and Chinese) and the mobile client ships with Ukrainian and English catalogs. Layouts are designed to handle long names, translated strings, and varied scripts without breaking.

---

## Contributor expectations

Accessibility is a standard engineering requirement for all user-facing changes, not a post-release pass.

### Reuse accessible building blocks

- Follow the interaction and accessibility rules in [`UX-CONTRACT.md`](./UX-CONTRACT.md), [`docs/design/motion-accessibility.md`](./docs/design/motion-accessibility.md), [`docs/design/readability.md`](./docs/design/readability.md), and [`docs/design/platforms.md`](./docs/design/platforms.md).
- Reuse shared primitives—such as `shared/ui/Modal`, `shared/ui/Input`, `shared/ui/Select`, `shared/ui/Tooltip`, `shared/ui/Dropdown`, and `shared/ui/Toggle`—rather than building custom overlays or inputs that break focus management, Escape dismissal, or ARIA semantics.
- Never rely on hover alone for essential actions or information, and never rely on color alone to communicate status or errors.

### Automated checks and CI gates

Contributors must run the relevant verification commands before opening a pull request:

- **Unit and component tests (`pnpm test` / `pnpm test:frontend`):** Vitest suites verify label/error associations, keyboard navigation, focus trapping and return, nested overlays, and reduced-motion behavior in shared controls.
- **Design and readability suite (`pnpm --dir apps/web test:design`):** Playwright tests inspect Feed, Profile, and Messenger at `1280px/100%`, `390px/100%`, and `320px/200%`, checking layout overflow, keyboard operation, target sizes, and computed text contrast.
- **End-to-end tests (`pnpm --dir apps/web test:e2e`, `pnpm --filter @eternal/desktop e2e`):** Exercise real user journeys across web and desktop.
- **Storybook review (`pnpm --dir apps/web storybook`):** Includes dark/light preview backgrounds, color-contrast checking, viewport presets, and a `100% / 150% / 200%` text-size toolbar.
- **Lighthouse CI (`pnpm lhci`):** Enforces a minimum automated accessibility score of `0.95` on the web production build (`.lighthouserc.json`).
- **Design & code hygiene (`pnpm design:check`, `pnpm lint`, `pnpm typecheck`):** Validates deterministic tokens, documentation links, linting, and strict TypeScript.

### Evidence in pull requests

For any user-facing change, include in the pull request description:

1. Confirmation that keyboard-only navigation, visible focus, and Escape/focus-return behavior were checked.
2. Confirmation that `prefers-reduced-motion` and enlarged text / narrow viewports do not break or obscure controls.
3. Relevant test results, screenshots, or short recordings when changing visual layout, contrast, or interactive states.

---

## Reporting accessibility issues

If you encounter a barrier while using Eternal, or need help completing a task, please report it directly:

- **GitHub Issues (preferred):** Open a report using our [Bug Report template](https://github.com/rakuzan-knu/Eternal/issues/new?template=bug_report.md) and include `[A11Y]` in the title so maintainers can route it immediately.
- **Security-related concerns:** If an issue also involves a security or privacy vulnerability, follow [`SECURITY.md`](./SECURITY.md) instead of posting publicly.

### Helpful context to include

You do **not** need to disclose a disability or medical condition, and screenshots or recordings are completely optional. Sharing any of the following details helps us reproduce and fix the issue faster:

- **What you were trying to do** (for example, "sending a message in a community channel" or "changing notification settings").
- **Where it happened** (page URL, screen name, or client: Web, Desktop, or Mobile).
- **What happened vs. what you expected** (for example, "pressing Tab skipped the Send button" or "closing the dialog lost my place on the page").
- **Your environment** (operating system, browser or app version, and any assistive technology such as a screen reader, magnifier, or voice control).

### Severity

Maintainers assign or confirm severity during triage—reporters do not need to classify issues themselves.

| Severity | Impact on user experience | Practical examples |
| :--- | :--- | :--- |
| **Critical** | Completely blocks a core task with no practical workaround. | Cannot sign in, read or send messages, or dismiss a modal using a keyboard or screen reader; keyboard trap with no escape. |
| **High** | Makes a core task significantly harder or confusing, though a difficult workaround may exist. | Unlabeled primary action buttons; form errors that are not announced to screen readers; overlapping controls that clip the chat composer at 200% text size. |
| **Medium** | Creates friction in secondary flows or reduces comfort/readability. | Low contrast on secondary metadata or timestamps; missing focus return after closing a secondary menu; decorative animation that ignores reduced-motion settings. |
| **Low** | Minor inconvenience or polish issue that does not block understanding or completion. | Redundant screen-reader announcement on a decorative icon; minor heading-level skip that does not break navigation. |

### How we respond

We aim to keep every accessibility report transparent and actionable:

- **Acknowledgement:** Maintainers aim to acknowledge new accessibility reports within **3 business days** (and at most 5 business days during busy release periods).
- **Triage and workarounds:** During triage, we confirm severity, reproduce the issue, and share any known workaround or alternative path if one exists.
- **Target timelines:**
  - **Critical:** Prioritized for the next available patch or hotfix release.
  - **High:** Scheduled for the next planned sprint or minor release.
  - **Medium & Low:** Tracked in the backlog and batched with related UI or platform work.
- **Status updates and verification:** We post updates directly on the issue as fixes progress. Once a fix is merged or available in a preview build, we invite the reporter (if they wish) to verify that the barrier is resolved in their environment.

---

## Ownership and maintenance

Accessibility in Eternal is owned by the core frontend and platform maintainers listed in [`.github/CODEOWNERS`](./.github/CODEOWNERS) (`@subvincdebian` and `@chupikx228`).

### Responsibilities

- Triage incoming accessibility reports, confirm severity, and coordinate fixes across web, desktop, and mobile.
- Review user-facing pull requests against [`UX-CONTRACT.md`](./UX-CONTRACT.md) and the design accessibility guides.
- Maintain automated accessibility checks in CI (Vitest, Playwright readability/keyboard tests, Storybook contrast checks, and Lighthouse CI).
- Keep this document and the known limitations list accurate as features ship.

### Review cadence and ownership transfer

- This document is reviewed **at least every 6 months** and after major UI architecture or client-platform releases.
- When maintainer responsibilities change, ownership is transferred via a pull request updating both [`.github/CODEOWNERS`](./.github/CODEOWNERS) and this section of `ACCESSIBILITY.md`.

---

## Supported environments

Eternal is developed across three client surfaces. Automated accessibility and readability checks currently run on the web client; native mobile and desktop assistive-technology coverage is still expanding.

| Client | Supported platforms & browsers | Input methods | Verification status |
| :--- | :--- | :--- | :--- |
| **Web** (`apps/web`) | Current versions of Chromium-based browsers (Chrome, Edge), Firefox, and Safari on desktop and mobile viewports | Keyboard, mouse/trackpad, touch | Automated Vitest, Playwright (Chromium) readability/keyboard tests, Storybook contrast checks, and Lighthouse CI. |
| **Desktop** (`apps/desktop`) | Windows, macOS, and Linux via Electron 45 (Chromium renderer) | Keyboard, mouse/trackpad, global shortcuts | Shares the web renderer; Vitest unit tests and Playwright E2E tests. Native OS assistive-technology testing is partial. |
| **Mobile** (`apps/mobile`) | Expo 52 / React Native 0.76 (Expo Web in production; native Android and iOS builds in progress) | Touch, on-screen/external keyboard | Vitest unit tests and TypeScript checks. Native iOS VoiceOver and Android TalkBack audits are not yet complete. |

**Assistive technologies:** We build with semantic HTML, ARIA patterns, and keyboard support intended to work with screen readers (such as NVDA, JAWS, VoiceOver, and TalkBack) and OS display/motion settings. However, full manual screen-reader testing across every route and native client has not yet been completed, so we do not claim verified compatibility for every browser and assistive-technology combination.

---

## Known limitations

We document known accessibility barriers plainly so users know what to expect and what workarounds exist:

- **No automatic captions or transcripts for user media:** Uploaded videos, stories, reels, and voice messages do not currently generate automatic captions or text transcripts, and alternative text support for uploaded images varies across flows.
- **Variable contrast in custom chat themes:** Users can customize chat bubbles with gradients, translucent surfaces, image wallpapers, and procedural backgrounds. While solid bubbles use an automatic luminance check to pick readable text, mixed gradients, busy images, or extreme custom color choices can still reduce contrast.
  - *Workaround:* Choose a solid, high-contrast chat theme preset in chat appearance settings.
- **No full-application light mode yet:** Eternal's global application shell currently uses a dark theme. Existing light presets apply only to chat content customization.
- **Partial reduced-motion coverage on custom renderers:** Global CSS, Framer Motion (`MotionConfig reducedMotion="user"`), theme ripple transitions, and the procedural chat background all respect `prefers-reduced-motion: reduce`. Some custom canvas, WebGL, or media-player visualizers still require individual review.
- **Native mobile and desktop parity gaps:** Native iOS/Android distribution and native desktop store verification are still in progress. Native touch-target sizing (44pt/48dp), safe-area handling, and full VoiceOver/TalkBack/desktop screen-reader passes have not yet been completed across all screens.
  - *Workaround:* Use the web client at [eternalnet.vercel.app](https://eternalnet.vercel.app) for the most thoroughly tested keyboard and readability experience.

---

## Feedback and improvements

If you have suggestions for improving this statement, our accessibility testing, or our contributor guidelines, please share them in [GitHub Discussions](https://github.com/rakuzan-knu/Eternal/discussions) or open a pull request.

If you are experiencing an active accessibility barrier while using Eternal, please use the [Reporting accessibility issues](#reporting-accessibility-issues) process above so we can triage and track a fix.
