# Pocket Postman

A lightweight mobile API client, in the spirit of Postman, Bruno and Insomnia, for Android and iOS. Built with [Lynx](https://lynxjs.org) + ReactLynx and TypeScript (strict). All data stays on the device in SQLite, and secrets are kept in the platform keychain/keystore. No backend, accounts, sync or analytics.

## Download Android APK

**[Download Pocket Postman for Android](https://github.com/afryn123/Pocket-Postman/releases)**

Open a published release, expand **Assets**, and download the `.apk` file (for example, `app-debug.apk`). The source-code ZIP and TAR.GZ files are for developers, not Android installers.

Open the downloaded APK on your Android device to install it. If prompted, allow installation from the browser or file manager you used. Android 7.0 (API 24) or later is required. Once installed, the app runs without a computer, USB connection, or Lynx Go.

## Features

- **Request builder**: GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, QUERY, CONNECT, TRACE and validated custom methods. Query params, headers (each can be toggled), timeout, and send/cancel.
- **Auth**: None, Bearer, Basic, API Key (header or query).
- **cURL**: import a pasted Bash-style command into a new request, or copy the current request as cURL with values from the active environment.
- **Body**: None, JSON (validated, with a formatter), Text, x-www-form-urlencoded, multipart/form-data (text fields only).
- **Response viewer**: status, duration, size, headers. Pretty view is a collapsible JSON tree with syntax colors; Raw view shows the text; Copy is available. Large bodies are truncated for display, with a notice.
- **Collections**: create, rename, delete, save, edit, duplicate, move and delete requests, and search.
- **Environments**: multiple environments with `{{variable}}` interpolation in the URL, params, headers, auth and body. Secret variables are masked. Undefined variables are reported before sending.
- **History**: the latest 500 executions, with search, a method filter, reopen, delete and clear all. Credentials are redacted and response bodies are never stored.
- **Settings**: dark (default) or light theme, and deleting all local data.

## Requirements

| Tool | Version |
| --- | --- |
| Node.js | 20.19+ or 22.12+ (24 recommended; the tests use the built-in `node:sqlite`) |
| pnpm | 10+ (`npm i -g pnpm` or `corepack enable pnpm`) |
| Android | Android Studio (Ladybug+), JDK 17, Android SDK 35, device/emulator on API 24+ |
| iOS | macOS, Xcode 15+, CocoaPods ≥ 1.11.3, [XcodeGen](https://github.com/yonaskolb/XcodeGen), iOS 13+ |

## Quick start (JavaScript side)

```bash
pnpm install
pnpm typecheck   # TypeScript (app + tests)
pnpm lint        # Biome
pnpm test        # unit + SQLite integration tests
pnpm build       # -> dist/main.lynx.bundle
```

> **Why not Lynx Explorer?** The app relies on three custom native modules: `PocketDatabase` (SQLite), `PocketSecureStorage` (Keychain/Keystore) and `PocketClipboard`. A generic Lynx Explorer does not have them, so the app shows a "Native module … is not registered" screen there. Run it in the host apps below.
> `pnpm dev` prints a QR code for Lynx Explorer, but Explorer only shows that error screen for this app. The host apps currently load the bundle from their own assets only; loading from the dev server needs a URL-capable template provider, which is not implemented yet.

## Import and copy cURL

On the Request screen, tap **Import cURL**, paste the command, then tap **Preview request** and **Open request**. Import only opens a new draft; use **Send** or **Save** when ready. Select the Bash format when copying cURL from browser developer tools. Bash quotes, multiline continuations, and common `$'…'` escaped strings are supported; PowerShell and Windows CMD quoting are not.

Supported request options include URL, `-X`/`--request`, `-H`/`--header`, `-u`/`--user`, bearer auth, literal cookies, `--max-time`, `--data`, `--data-raw`, `--data-binary` (literal text), `--data-urlencode`, `--json`, `-G`/`--get`, `-I`/`--head`, and text-only `--form`/`--form-string`. File reads/uploads, stdin, proxy settings, shell expansions, and TLS verification overrides are rejected instead of executed or silently dropped. The app's native networking always follows redirects.

Tap **Copy as cURL** to preview and copy a command for Bash, Git Bash, or WSL. Export validates the request and resolves the active environment exactly as Send does, including auth values. The copied text can contain credentials. Import/export does not send a network request or create a history entry.

Saved imported credentials, including sensitive headers, query parameters, form fields and JSON fields, are kept in secure storage and restored when the request is reopened. Opaque text bodies are also kept in secure storage. The pasted command itself is not saved or logged.

## Android build

The Gradle 8.9 Wrapper is included; a global Gradle installation is not required. Set `JAVA_HOME` to your JDK 17 directory and install Android SDK 35. Enable USB debugging on the device and authorize the computer when prompted.

On Windows PowerShell:

```powershell
pnpm build                       # produces dist/main.lynx.bundle
cd android
.\gradlew.bat installDebug       # build and install on a connected device/emulator
```

On macOS/Linux, use `sh ./gradlew installDebug`. To build an APK without installing it, use the `assembleDebug` task. The first invocation downloads Gradle 8.9 and verifies its SHA-256 checksum. Release builds use `assembleRelease` and require signing configuration first.

The `copyLynxBundle` Gradle task copies `dist/main.lynx.bundle` into the APK assets before every build. It fails with a clear message if you forgot `pnpm build`.

## iOS build (macOS)

```bash
pnpm build
cd ios
xcodegen generate                # creates PocketHitAPI.xcodeproj from project.yml
pod install                      # creates PocketHitAPI.xcworkspace
open PocketHitAPI.xcworkspace    # select a team for signing, then Run
```

A pre-build script copies `dist/main.lynx.bundle` into the app resources.

## Native integration

Both host apps follow the official guide, [Integrate Lynx with existing apps](https://lynxjs.org/guide/start/integrate-with-existing-apps.html) (Lynx SDK **4.2.0**, PrimJS **4.2.1**):

| | Android (`android/`) | iOS (`ios/`) |
| --- | --- | --- |
| Engine init | `PocketHitApplication`: Fresco, then `LynxServiceCenter` (Image, Log, **Http**), then `LynxEnv.inst().init(...)` | `AppDelegate`: `[LynxEnv sharedInstance]`; `LynxService` pod subspecs `Image`, `Log`, `Http` |
| View | `MainActivity`: `LynxViewBuilder` + `XElementBehaviors` + `AssetTemplateProvider` | `ViewController`: `LynxView` + `LynxConfig` + `BundleTemplateProvider`, sized to the safe area |
| `<input>`/`<textarea>` | `xelement` + `xelement-input` | `XElement` pod |
| Module registration | `LynxEnv.inst().registerModule(...)` | `[config registerModule:...]` |

The **HTTP service is required**: Lynx `fetch` uses it to perform requests.

### Native module contract

To keep the bridge simple and identical on both platforms, every method takes **only string arguments** and replies through a callback with **one JSON string** (see `src/lib/native-modules.ts`):

| Module | Methods | Reply |
| --- | --- | --- |
| `PocketDatabase` | `execute(sql, paramsJson, cb)`, `executeBatch(statementsJson, cb)` (one transaction), `deleteDatabase(cb)` | `{rows}` or `{changes}`, or `{error}` |
| `PocketSecureStorage` | `setItem(key, value, cb)`, `getItem(key, cb)`, `removeItem(key, cb)`, `clear(cb)` | `{value}` or `{error}` |
| `PocketClipboard` | `setString(text, cb)` | `{value: null}` or `{error}` |

- **SQLite**: Android uses `android.database.sqlite` and iOS uses the system `libsqlite3`. Both bind every parameter, enable foreign keys on open, and run on a single serial background queue.
- **Secure storage**: Android encrypts values with AES-256-GCM using a key in the **Android Keystore**. iOS uses the **Keychain** (`WhenUnlockedThisDeviceOnly`). The database is excluded from backups on both platforms.

`tests/native-protocol.test.ts` runs the JS side of this contract against a fake implementation.

## Architecture

```text
src/
├── app/              App shell: boot (DB init + settings), bottom navigation, shared app state
├── components/       Small reusable UI: Button, TextField, Modal, Tabs/Chips, KeyValueEditor, …
├── features/
│   ├── request/      http-methods.ts (single method config), builder (pure: interpolation,
│   │                 URL/headers/auth/body, validation), service (save/load/send + history),
│   │                 repository (SQL), screens + components
│   ├── response/     formatting (JSON detection, truncation) + viewer + JSON tree
│   ├── collections/  repository + screen
│   ├── environments/ repository, service (interpolation, secrets), selector + screen
│   ├── history/      repository, sanitize (redaction), screen
│   └── settings/     settings repository (key/value) + screen
├── database/         client (driver interface + native driver), schema, migrations
├── lib/              native-modules (typed bridge), http (fetch + timeout/cancel),
│                     secure-storage, clipboard
├── styles/           tokens.css (dark/light CSS variables), global.css
└── utils/            json, format, validation, encoding (UTF-8/base64), id (UUID, timestamps)
tests/                rstest suites (Node), with node:sqlite standing in for the native driver
android/  ios/        host apps and native modules
```

Layering is `screens → services → repositories → database/client`. UI components never run SQL. Repositories are plain function modules. State lives in one small React context (`AppState`); no state library is needed.

### Database

Schema version 1 is in `src/database/schema.ts`. The tables are `collections`, `requests`, `environments`, `environment_variables`, `request_history` and `settings`, with UUID ids, UTC ISO-8601 timestamps and indexes on the fields used for lookups and sorting.

- `requests.collection_id` uses `ON DELETE CASCADE`: deleting a collection deletes its requests.
- `request_history.request_id` uses `ON DELETE SET NULL`: history survives request deletion.
- `environment_variables` has `UNIQUE(environment_id, key)` and `ON DELETE CASCADE`.
- Secret values are stored as `NULL` in SQLite and kept in secure storage. Auth secrets are never written to `auth_config`.
- History is trimmed to the newest 500 rows in the same transaction as each insert.

**Migrations** (`src/database/migrations.ts`) use `PRAGMA user_version`. To change the schema, append `{ version: 2, statements: [...] }`. Each migration runs in one transaction together with the version bump.

## Security

- Secrets (secret variables, bearer tokens, basic-auth passwords, API key values) live only in the Keychain/Keystore.
- History stores the **unresolved** request (with `{{variables}}`) and redacts credentials. That covers known secret values (raw and URL-encoded), auth fields, sensitive headers, sensitive query, form and JSON fields, and error messages. Response bodies are never stored.
- Before credentials are sent over plain `http://`, the app asks for confirmation.
- TLS certificate verification is never disabled. Plain HTTP is allowed (`usesCleartextTraffic` / ATS `NSAllowsArbitraryLoads`) so local APIs can be tested.
- Header values are checked for CR/LF injection, and custom methods must be RFC 9110 tokens.
- The app makes no analytics or other outbound calls besides the user's own requests. Settings → *Delete all local data* wipes the database and every secret.

## Testing

`pnpm test` runs unit and SQLite integration tests:

- **Unit**: variable interpolation, URL/query building, header construction and validation, auth (Bearer/Basic/API key), JSON validation, redaction, response formatting, timeout/cancel/error classification.
- **Integration (SQLite)**: migrations and foreign keys, transaction rollback, request save/load/duplicate/delete, collections (cascade, move), environments (secret storage, unique keys), settings, history (search/filter/limit/sanitized recording).
- **cURL**: shell quoting, supported flags, multipart and JSON round trips, environment-aware export, rejected shell/file/TLS operations, and secure save/load/duplicate/history behavior for imported credentials.

## Known limitations

- **Not yet run on a device.** This repository was built on Windows without a JDK, Android SDK or Xcode. The JS bundle builds, type-checks and passes all tests, but the Android and iOS host apps have **not been compiled or run**. The native code follows the documented Lynx 4.2 APIs. These points are inferred and should be checked first on a real device:
  - iOS: that linking the `LynxService/Http` subspec is enough to register the HTTP service (the docs do not show an explicit iOS registration call), and that `XElement` registers `<input>` automatically.
  - Native module callbacks are invoked from a background queue/thread. If your Lynx version requires the JS thread, dispatch the callback accordingly.
  - Layout on small screens and with the virtual keyboard (`adjustResize` on Android; there is no keyboard-avoidance code on iOS).
- **Cancel and timeout are enforced in JS.** Lynx `fetch` has no `AbortController`, so a cancelled or timed-out request may still finish natively; its result is ignored.
- **Method support depends on the native HTTP stack.** OkHttp and NSURLSession usually reject `CONNECT`, and some reject `TRACE`. `QUERY` and custom methods are passed through unchanged. A rejection is shown as an "unsupported method" error, never silently changed to another method.
- **Bodies are text.** There is no FormData/Blob in Lynx, so multipart supports text fields only (no files). Responses are read as text (binary bodies are not rendered), and the shown size is the UTF-8 length of the decoded body.
- Redirects are followed by the native HTTP stack and cannot be configured.
- Secret values shorter than 3 characters are not redacted by value (field-based redaction still applies).
- History snapshots keep request bodies, with known secrets and sensitive JSON/form fields redacted.
