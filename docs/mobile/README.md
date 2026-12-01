# 📱 Mobile Client (Expo / React Native)

The mobile client lives in [`apps/mobile`](../../apps/mobile). It is an **Expo 52 / React Native 0.76** application written in TypeScript, organized with the same Feature-Sliced Design layers as the web client (`app`, `pages`, `widgets`, `features`, `entities`, `shared`).

## Status: Implemented (web build in production; native distribution in progress)

- **Screens:** authentication (login, register, forgot password), Feed (posts, media gallery, comments), Stories (viewer, editor, drawing, music), Reels (feed, grid, comments, creation), Chat (conversation list, thread, group info, image viewer), Communities, Search, Notifications, Profile, Music Hub, Shop, Settings (account, security, privacy, notifications, integrations, family, showcase) and legal/help pages.
- **Platform features:** push notifications (`expo-notifications` + backend `PushDispatchService`), biometric app lock (`expo-local-authentication`), hardware-backed token storage (`expo-secure-store` via `mobileSecureStorage`), haptics, image picker/manipulation, screen-capture protection, deep linking (`expo-linking`) and Sentry error tracking.
- **Security:** E2EE message and device crypto implemented with `@noble/*` primitives in [`src/shared/lib/e2ee`](../../apps/mobile/src/shared/lib/e2ee), parallel to the WebCrypto web implementation.
- **Offline behavior:** TanStack Query `onlineManager` wired to `@react-native-community/netinfo`, Zustand persistence for local preferences, and per-screen offline states. A local database/outbox sync engine (equivalent to the web IndexedDB outbox) is **not yet implemented**.
- **Localization:** built-in i18n catalog (`src/shared/lib/i18n`) with Ukrainian/English translations and plural rules.
- **Testing:** Vitest unit tests (`pnpm --filter @social-network/mobile test`) plus `tsc --noEmit` typecheck.

## Structure

```text
apps/mobile/
├── app.json                  # Expo configuration
├── vercel.json               # Expo Web deployment project root
├── src/
│   ├── app/App.tsx           # Root: providers, auth routing, offline wiring
│   ├── pages/                # Route-level screens (FSD pages layer)
│   ├── widgets/              # Composed UI blocks
│   ├── features/             # User scenarios (security lock, etc.)
│   └── shared/               # ui/ kit, lib/ (push, e2ee, i18n, network, biometrics), api/ client
```

Shared logic is imported from workspace packages: `@social-network/shared-contracts`, `shared-api-client`, `shared-stores`, `shared-crypto`, `shared-content` and `shared-utils`.

## Scripts

| Command | Purpose |
| :--- | :--- |
| `pnpm dev:mobile` | Start the Expo dev server (root script) |
| `pnpm --filter @social-network/mobile android` / `ios` | Launch on Android / iOS target |
| `pnpm --filter @social-network/mobile build:web` | Export the Expo Web bundle |
| `pnpm --filter @social-network/mobile typecheck` | TypeScript check |
| `pnpm --filter @social-network/mobile test` | Vitest unit tests |

## Deployment

- **Expo Web** is deployed as its own Vercel project rooted at `apps/mobile` (see [docs/DEPLOYMENTS.md](../DEPLOYMENTS.md)); `EXPO_PUBLIC_WEB_URL` points it at the desktop website.
- **Native Android/iOS** distribution uses separate native builds. An EAS Build/release pipeline is **not yet configured** — no `eas.json` and no mobile workflow in `.github/workflows`. This is the main open item for shipping the native apps to the App Store / Play Store.

## Related documentation

- [Platform adaptation rules](../design/platforms.md) and [component portability](../design/component-portability.md)
- [Design reference](../design/README.md)
- [Backend push contract](../architecture/realtime.md), shared schemas in `packages/shared/contracts/src/push.ts`
- Desktop counterpart: [apps/desktop/README.md](../../apps/desktop/README.md) and [docs/desktop](../desktop/DESKTOP_PLAN.md)
