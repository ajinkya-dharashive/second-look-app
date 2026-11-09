# OBD2 Scanner App — Phase 1 Design Doc

Oct 29, 2026 · @Ajinkya Dharashive · Updated after the Phase 1 build

## At a glance

One BLE handshake and parse step decide whether the user sees explained fault codes or a clean "no codes" screen.

The app is called **Second Look** (package `com.xenio.secondlook`). It runs on React Native (Expo, TypeScript). Everything that talks to the adapter sits behind one small interface, so the real Bluetooth link, a WiFi link and a built-in simulator are interchangeable and the same scan flow runs on any of them.

## BLE connection and read sequence

1. Request Bluetooth permissions (Android 12+: scan and connect; older: location), then scan for nearby BLE devices and show named ones in a picker. Likely OBD adapters (names containing OBD, ELM, V-Link, MODAXE and similar) sort first.
2. Connect to the selected adapter and discover its services. The transport picks the characteristics itself: a single characteristic that is both writable and notifiable (FFF1 / FFE1 style) if one exists, otherwise the first writable plus the first notifiable one, skipping the generic access services. nRF Connect is the fallback if auto-detection fails on the MODAXE.
3. Send the ELM327 init commands (`ATZ`, `ATE0`, `ATL0`, `ATSP0`) and wait for `OK` on all but `ATZ`, which returns the adapter banner. If any fails, retry the whole init once, then show a connection error.
4. Write `03` to read stored DTCs; parse the hex reply into code strings (e.g. `P0171`). An empty or `NO DATA` reply means no codes, not an error.
5. Read live data: `010C` RPM, `0105` coolant temperature, `010D` speed. A failure here does not fail the scan.
6. Look up each DTC in the local database and attach its explanation and urgency.
7. Save the run to the scan history and open its details page.

Commands are sent one at a time. Replies are reassembled from notification chunks and complete when the `>` prompt arrives, with a 5-second timeout per command. This logic lives once, in `LineTransport` (`src/ble/lineTransport.ts`); the BLE and WiFi transports extend it and only supply the raw write and the connect/disconnect handling.

Over WiFi, steps 1 and 2 are replaced by a TCP connect to the adapter's address (default `192.168.0.10:35000`, 8-second connect timeout); steps 3 onward are identical.

## Project structure

```
App.tsx                      # state, navigation, scan/clear orchestration
src/
  ble/
    transport.ts             # ObdTransport interface, ConnMode, TransportError
    lineTransport.ts         # shared command queue and '>' reply assembly
    bleTransport.ts          # real BLE (react-native-ble-plx), permissions, device scan
    bleTransport.web.ts      # stub so the web build bundles without Bluetooth
    wifiTransport.ts         # TCP to a WiFi adapter (react-native-tcp-socket, loaded lazily)
    wifiTransport.web.ts     # stub for the web build
    wifiAddress.ts           # default host/port and "host[:port]" parsing
    simulatedTransport.ts    # fake ELM327 with six scenarios
  obd/
    obdParser.ts             # hex reply -> DTC strings / RPM / coolant / speed
    scanner.ts               # runScan, clearCodes, ScanResult, ScanError
    health.ts                # health score and severity ordering
  dtc/
    dtc_codes.json           # the 209 hand-written codes; also the source for tests and the web build
    dtcDatabase.ts           # loads the dataset, lookupDtc with fallback
    search.ts                # library search and urgency filter
  dashboard/
    dashboardLights.ts       # 20 warning lights: meaning, level, what to do
  reminders/
    expiry.ts                # date logic for PUC / insurance expiry
    notifications.ts         # local notifications (expo-notifications, loaded defensively)
  storage/
    scanStore.ts             # scan history (AsyncStorage), per-vehicle lookup
    garage.ts                # the list of vehicles + the active one, migration, renewals across vehicles
    vehicleStore.ts          # Vehicle type, label, chassis/engine number cleanup, VIN migration
    profileStore.ts          # local profile, initials, email check
  ui/
    theme.tsx                # palettes, ThemeProvider, useTheme, makeStyles
    icons.tsx  DashboardIcon.tsx  dashboardPaths.ts  Field.tsx
    Logo.tsx  Header.tsx  BottomNav.tsx
    ScanScreen.tsx           # the Home screen
    HealthCard.tsx  DtcModal.tsx  VehiclePicker.tsx
    ResultsScreen.tsx        # details of one run, or a scan error
    HistoryScreen.tsx  LibraryScreen.tsx
    SettingsScreen.tsx  ProfileScreen.tsx
    VehiclesScreen.tsx       # list of vehicles
    VehicleScreen.tsx        # add / edit one vehicle
```

Libraries: `react-native-ble-plx` (BLE, needs a development build, not Expo Go), `@react-native-async-storage/async-storage`, `react-native-svg` (icons, health ring, car; the 20 dashboard-light symbols are paths copied from Material Design Icons, Apache-2.0, into `src/ui/dashboardPaths.ts`), `expo-font` with `@expo-google-fonts/manrope` and `@expo-google-fonts/dm-mono` (bundled, so no network), `expo-notifications` (renewal reminders), `react-native-tcp-socket` (WiFi adapters; native code, so it needs a native build), Jest with `ts-jest` for tests.

The `.web.ts` stubs mean the same code runs in Chrome via Expo web, where the simulator is the only transport.

## Visual design system (from Figma reference)

Adopting the reference's color and type system. Phase 1 started as a single scan-and-results flow; the Home screen was later brought much closer to the reference dashboard (see UI flow).

| Token | Hex | Use |
| --- | --- | --- |
| Ink | #171915 | Primary text, dark surfaces |
| Paper | #f2f0e8 | App background |
| Surface | #fbfaf5 | Card background |
| Muted | #777a70 | Secondary text |
| Line | #deddd4 | Borders |
| Lime | #d7ff45 | Primary accent — scan card, active nav, highlights |
| Blue | #5c9eff | Informational accent |
| Orange | #ff9e58 | Moderate-urgency accent |
| Danger | #e9683a | Critical-urgency accent |

(These are the light-mode values; see Dark mode below.)

Typography: Manrope for UI text, DM Mono for labels, badges, and DTC codes (uppercase, letter-spaced). Both are bundled through the `@expo-google-fonts` packages, so the app needs no network.

Urgency badge colors, carried over from the reference's severity-pill pattern:

| Urgency | Badge background | Badge text |
| --- | --- | --- |
| Critical | #fee7de | #e9683a |
| Moderate | rgba(255,158,88,0.16) | #d56b20 |
| Low | #e4ead8 | #657642 |
| Informational | rgba(92,158,255,0.14) | #367bdc |

Cards use an 18 px radius and a soft shadow; icons are the reference's 24×24 stroke set, ported to `react-native-svg`.

### Dark mode

Colours are semantic tokens in `src/ui/theme.tsx`, with a light and a dark palette. Screens never import raw colours: each calls `useTheme()` and builds its styles with `makeStyles`, so the whole app redraws when the scheme changes.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| text | #171915 | #f2f0e8 | Primary text and outlines |
| ink | #171915 | #2a2e25 | Dark fills: health card, icon squares, nav bar (dark in both schemes) |
| onInk | #fbfaf5 | #fbfaf5 | Text on an ink fill |
| onLime | #171915 | #171915 | Text and icons on the lime accent |
| paper | #f2f0e8 | #11130f | App background |
| surface | #fbfaf5 | #1a1d17 | Cards |
| raised | #f3f1e9 | #23271f | Rows inside cards, inputs |
| muted | #777a70 | #9a9d92 | Secondary text |
| line | #deddd4 | #2f332a | Borders |

Lime, blue and orange stay the same; danger is slightly lighter in dark mode. Urgency badges and the dashboard-light colours have dark variants (`urgency` from `useTheme()`, `lightColors(scheme)` in `DashboardIcon.tsx`).

Settings › Appearance has System, Light and Dark. The choice is stored under `obd.theme`; "System" follows the phone's setting. `app.json` sets `userInterfaceStyle` to `automatic`, which Android applies from the Oct 29 build; the Dark choice was checked on the phone.

Reference elements still out of scope: the desktop sidebar, live-data sparklines, the service-due card and battery voltage. The vehicle health ring, which was out of scope at first, is now in (see Health score).

## App icon and splash

The launcher icon is the Second Look logo: a lime tile with the dark eye. Files are in `assets/` and wired in `app.json`: `icon.png` (full-bleed lime), `android-icon-foreground.png` and `android-icon-background.png` (the eye inside the adaptive-icon safe zone on lime), `android-icon-monochrome.png` (a silhouette for themed icons), `splash-icon.png` (the rounded tile, shown on the paper colour) and `favicon.png`. The splash has no dark variant yet. All six were generated from the same logo shapes as `src/ui/Logo.tsx`.

## Navigation

**Header bar:** every screen has a bar at the top with the Second Look logo (a lime tile with an eye, drawn in `src/ui/Logo.tsx`) and the name. On any screen other than Home, a "<" back button (icon only) sits to the left of the logo in the same row. The bar has a thin divider line and stays fixed while the page scrolls.

**Bottom bar:** a floating dark bar with three tabs, as in the reference's mobile nav: **History · Home · Settings**, with Home in the centre as a lime button. Pages opened from a tab show a "<" back button (icon only) and return to the tab they were opened from; that tab stays highlighted.

| Page | Opened from |
| --- | --- |
| Run details (or a scan error) | Home (after a scan, View report, Show all) or a History row |
| Code library | Home card or Settings |
| Profile | Settings |
| Vehicles (the list) | Settings, or "Manage vehicles" in the Home picker |
| Vehicle details (add or edit one) | The Vehicles list; or, from Home, the vehicle chip when there is 0 or 1 vehicle, or a renewal row |

Back from Vehicle details returns to the Vehicles list when it was opened from there, otherwise to the tab it came from.

On Android the hardware back button does the same: pages return to where they were opened from, other tabs return to Home, and Home leaves the app. An open vehicle picker closes first.

## DTC database schema

The phone reads `assets/dtc.db`, a SQLite file bundled with the app and read with `expo-sqlite` (see "Fault-code database" below). The 209 hand-written codes in `src/dtc/dtc_codes.json` remain the source of truth for those entries, and also back the tests and the web build.

| Field | Type | Example |
| --- | --- | --- |
| code | string | "P0171" |
| short_description | string | "System too lean (Bank 1)" |
| explanation | string | "The engine is getting too much air or too little fuel on bank 1." |
| likely_causes | array of string | ["Vacuum leak", "Failing MAF sensor", "Weak fuel pump"] |
| urgency | enum | Critical \| Moderate \| Low \| Informational |
| category | string | "Fuel & Air Metering" |

An unmapped code falls back to a generic "Unrecognized code" entry (Moderate, category Unknown) that points to the manufacturer documentation, rather than crashing the lookup. Tests check every entry for a unique code, a valid urgency and non-empty fields.

The dataset has 209 codes: 47 Critical, 97 Moderate, 46 Low, 19 Informational. The ratings are unreviewed and need a check by someone who knows cars.

## Data stored on the device

All local, in AsyncStorage. Nothing leaves the device and there is no account.

| Key | Holds |
| --- | --- |
| `obd.history` | Scan history, newest first, capped at 100 |
| `obd.log` | Diagnostic event log, last 1,500 lines |
| `obd.vehicles` | The list of vehicles. Each has an id, nickname, year, make, model, chassis number, engine number, PUC expiry and insurance expiry (dates stored as YYYY-MM-DD) |
| `obd.activeVehicle` | The id of the active vehicle |
| `obd.profile` | Name, email |
| `obd.theme` | `system`, `light` or `dark` |
| `obd.wifiAddress` | The WiFi adapter address last typed |
| `obd.vehicle` | Old single-vehicle record. No longer written; read once to migrate it |

A scan run is `{ timestamp, vehicle?, vehicleId?, codes[], live: { rpm, coolantC, speedKmh } }`. The vehicle label and id are stored with each run, so old runs still say which car they were and History can filter by vehicle. Scans from before vehicle ids existed are matched to a vehicle by their label. When the very first vehicle is added, earlier scans with no vehicle are given to it. A scan saved before history existed (`obd.lastScan`) is migrated into the history once. Corrupt or unavailable storage loads as empty rather than crashing.

**Vehicle migration:** on first launch after the update, a saved `obd.vehicle` with any details becomes the first entry of `obd.vehicles` (given an id) and the active vehicle. The old key is left in place. `activeVehicle()` falls back to the first vehicle if the saved id no longer exists.

## Renewal reminders

Code lives in `src/reminders/`.

- `expiry.ts` is pure logic and fully tested: date parsing and validation (leap years included), the typing mask, whole-calendar-day counting, the status (`expired`, `soon` for 0 to 15 days, `ok`), the due list for Home, and `reminderTime`.
- `reminderTime` returns 9:00 local time on the day 15 days before expiry. If that moment has passed, it returns the next 9:00 provided that is still on or before the expiry day, otherwise nothing. Expired documents return nothing.
- `notifications.ts` schedules one local notification per document per vehicle (`renewal-<vehicleId>-puc`, `renewal-<vehicleId>-insurance`) with `expo-notifications`, so every vehicle is covered, not only the active one. It cancels every scheduled notification whose id starts with `renewal-` (which also clears deleted vehicles and the old single-vehicle ids) and recreates them whenever a vehicle is saved or deleted, and re-syncs on every launch. The notification text names the vehicle. It asks for permission only right after a save, creates the Android channel first, and returns one of `scheduled`, `nothing`, `denied` or `unavailable`.
- The notifications module is loaded defensively. On web, or on an app build made before the package existed, it returns `unavailable` instead of crashing, and the Vehicle screen says so. Home's renewal card does not depend on it.
- `expo-notifications` adds native code and is registered in `app.json`; it was built into the Oct 29 Android build.

## Health score

Shown on the Home health card as a ring out of 100. It is an estimate from the active codes, not a manufacturer metric: start at 100, subtract 25 per Critical code, 10 per Moderate, 4 per Low and 1 per Informational, never below 0. With no scan the ring is empty and shows "—".

## UI flow

### Home

Top to bottom:

1. Date, a time-of-day greeting with the profile's first name, and a vehicle chip showing the active vehicle (name, then chassis number or engine number). With no vehicle or one vehicle the chip opens Vehicle details; with more than one it opens a picker to switch the active vehicle, with a "Manage vehicles" link. A "Needs renewing" card follows the health card when a PUC or insurance date, for any vehicle, is expired or within 15 days; with more than one vehicle each row names its car, and tapping a row opens that vehicle.
2. **Health card** (ink): title and one-line summary that depend on the last scan ("Run your first scan", "Your car is doing great", "N items need attention"), the score ring, the car illustration, last-scan time and View report.
3. **Scan card** (lime): status row ("Ready to scan" / "Reading systems"), an animated progress bar while reading, the Start vehicle scan button and the note "Ignition on, engine can be off".
4. **At a glance:** coolant temperature, RPM and speed from the last scan, "—" until there is one.
5. **Needs attention** (only when the last scan has codes): up to two of the most urgent codes. Tapping one opens a dialog with the full explanation and likely causes. If there are more than two, a "Show all ›" link opens that run's details page.
6. **Code library** card.
7. **Connection:** a Bluetooth / WiFi / Simulator switch. Bluetooth has a Find adapters button and a list; WiFi has an address field (default `192.168.0.10:35000`, remembered, validated) and a note to join the adapter's network first; the simulator has six scenarios (2 codes, 6 codes, No codes, NO DATA, Drops, Init fails). The scan button stays disabled until a Bluetooth adapter is chosen or the WiFi address is valid. On web only the simulator is available.

The health card, scan result, live data and "Needs attention" list all show the active vehicle's latest scan.

### Run details page

| State | Shows |
| --- | --- |
| Codes found | An "N ACTIVE" count badge, live-data tiles, one expandable row per DTC, Scan again, and Clear codes |
| No codes | A clean empty state — check icon, "No codes found," a "Scan again" button |
| Error | A plain-language message + an outlined "Try again" button |

Each DTC row has an icon bubble and code coloured by urgency, the short description, a one-line cause summary and an urgency pill. Tapping expands "What this means" and "Likely causes" inline. Clear codes (Mode 04) asks for confirmation and is only offered for the latest scan, because clearing acts on the car, not on an old record. After clearing, the app rescans and shows the result.

### History

Every scan is a row: icon, "N codes found" or "No codes found", date and time, the vehicle name, and a badge for the worst urgency (or CLEAR). Tapping a row opens that run's details. Failed scans are not added. With more than one vehicle, filter chips (All vehicles plus one per vehicle) sit above the list.

### Code library

Reached from Home or Settings. Two tabs:

- **Fault codes:** a search box (matches the code, even partially, plus description, category and causes), urgency filter chips, and a list of all codes. Tapping a code opens the same dialog as on Home.
- **Dashboard lights:** a colour legend, a search box, and a card per light with an icon, name, a badge (STOP SAFELY, CHECK SOON, INFO) and expandable "What it means" / "What to do". A note says symbols vary between makes.

### Settings

A menu with three rows: Profile (name and initials), Vehicles (the active vehicle, or a count), and Code library, then an Appearance card (System, Light, Dark). Vehicles opens a list of every vehicle with an ACTIVE badge, a "Make active" button on the others, and "+ Add vehicle". Tapping a vehicle opens its details page, which has a "Delete this vehicle" button once it is saved (with a confirmation). Deleting the active vehicle makes the first remaining one active. Profile and Vehicle details are separate pages with a summary card, the form, and a Save button that stays disabled while a field is invalid (4-digit year, real PUC and insurance dates as DD/MM/YYYY, a plausible email). Chassis and engine numbers are optional and not strictly validated. Date fields insert the slashes as you type and show a hint such as "Expires in 8 days. This is due soon." A note says data is stored on the device only.

## Error handling and edge cases

- Bluetooth permission denied — a clear message to allow it in Settings, no crash
- Scanner not found or connect failed — "Device not found, make sure it's plugged in and powered"
- AT init sequence doesn't return `OK` — retry once, then "The adapter didn't respond"
- Mid-scan BLE disconnect — "Connection lost" state with a way to rescan
- DTC code not in the local database — fall back to a generic "unrecognized code" entry, never a blank or crashed card
- Empty or `NO DATA` Mode 03 reply — treated as "no codes found", not an error
- Corrupt or unavailable local storage — loads as empty, never crashes
- Every scan, success or failure, ends with the adapter disconnected

## Testing

- 296 automated tests (Jest): the WiFi transport against a fake adapter socket (reply assembly, ordering, timeouts, drops), the garage (add, switch, delete, migration, renewals across vehicles), scans per vehicle, the Mode 03 parser (single and multi-frame replies, with and without a count byte, spaces on or off, other code types, no data), live-PID decoding, the simulator, every DTC database entry plus the fallback, health score and ordering, scan history (order, cap, migration, corrupt data), vehicle and profile helpers, expiry and reminder logic, library search and the dashboard lights data.
- The full UI flow runs in Chrome through Expo web with the simulator: all six scenarios, Clear codes, persistence after reload, History and every Back path, the details dialog, library search and filters, Settings pages and form validation, and a phone-width layout.
- Multiple vehicles and dark mode were also checked in Chrome: migration of the old vehicle, adding and switching vehicles, Home and renewals following the active one, History filter chips, and the theme switch.
- Checked on the phone (Oct 29 build): the Second Look name and icon load, the header and settings render, dark mode, the WiFi screen, and the hardware back button (Settings returns to Home). Notifications: the permission prompt appears on save, and a PUC date 10 days out scheduled a reminder for 9:00 the next morning, as the rules say.
- Not covered yet: the real BLE transport against the MODAXE, the WiFi transport against a real adapter, and a notification actually firing.

## Build plan and status

| Block | Task | Deliverable | Status |
| --- | --- | --- | --- |
| 1 | BLE layer and ELM327 commands | Raw AT round-trip | Written; needs the adapter to run |
| 2 | DTC parser (Mode 03) and the local database | Real DTCs parsed and looked up | Done; 209 codes |
| 3 | Scan and results UI, urgency badges, local persistence | End-to-end UI | Done; verified in Chrome |
| 4 | Home dashboard, history, library, settings, renewal reminders | Reference-style app shell | Done; verified in Chrome |
| 5 | Android development build (EAS cloud build) | App installed on a phone | Done. A second build (Oct 29) added notifications, WiFi, the Second Look name, package ID and icon, with a new Android keystore; installed on the phone over adb |
| 6 | Test against the real vehicle and scanner | Confirmed read of at least one live DTC | Waiting on the adapter and a car |
| 7 | Fix whatever the real-world test breaks | Stable build meeting the PRD's success criteria | Not started |
| 8 | WiFi transport (FR20) | Scan over TCP, same flow | Written and unit-tested; in the Oct 29 build; needs a WiFi adapter to try |
| 9 | Multiple vehicles (FR19) | List, picker, per-vehicle reminders | Done; verified in Chrome |
| 10 | Dark mode (FR21) | Light, Dark and System themes | Done; verified in Chrome and on the phone |
| 11 | App icon, splash screen, favicon | Branded assets from the logo | Done: files in `assets/` and wired in `app.json` (lime tile with the eye; adaptive and themed Android icons; splash on the paper colour). Launcher name and icon confirmed in the Oct 29 build |

## WiFi transport and multiple vehicles (PRD FR19, FR20)

### WiFi transport

- `WifiTransport` extends `LineTransport` and opens a plain TCP socket to the adapter. The socket is created by an injectable `connect` function, which defaults to `react-native-tcp-socket` loaded with `require` on first use, so tests and the web build never load the native module. The ELM327 flow in `scanner.ts` is unchanged.
- A closed or errored socket rejects the command in flight with `connection lost` and reports the link as down, the same as BLE. The connect step times out after 8 seconds.
- `react-native-tcp-socket` adds native code, so WiFi needed a native build; it built and linked in the Oct 29 Android build.
- The phone must join the adapter's WiFi network, so it loses internet while connected. The app is offline anyway; the Connection card says so.
- Not tried against a real adapter: the MODAXE V2.2 is Bluetooth only. The default address and port are the common ones for WiFi ELM327 adapters.

### Multiple vehicles

- State lives in a `Garage` (`{ vehicles, activeId }`) handled by pure functions in `src/storage/garage.ts` (`upsertVehicle`, `removeVehicle`, `setActive`, `activeVehicle`, `allDueItems`), all unit-tested.
- Scans are saved with the active vehicle's label and id. `latestScan` picks the newest scan for a vehicle, which feeds the Home health card, live data and Clear codes (Clear is still offered only on that latest scan).
- Deleting a vehicle removes its record and reminders; its past scans stay in History under the label they were saved with.

## Logging and diagnostic report (PRD FR22)

- `src/log/logger.ts` keeps a ring buffer of the last 1,500 events (`log(category, message)`, categories app, ble, wifi, obd, scan). It is saved to AsyncStorage under `obd.log` (debounced, 1.5 s) once `startLogging()` runs at launch, which also reloads earlier sessions so a crash leaves a trail. Messages are mirrored to `console.log`, so a tethered phone can be followed with `adb logcat`.
- What is logged: every command sent and reply received (control characters made visible), the partial reply on a timeout, BLE scan results, every service and characteristic with its properties, the pair chosen for write and notify, connection drops, WiFi connect, close and error events, and the scan steps with the final codes and live values.
- `src/log/report.ts` builds the plain-text report: app version, phone and OS, connection mode and adapter or address, active vehicle name, the last 5 scans, then the log. The profile, chassis and engine numbers are left out. The log part is trimmed, oldest lines first, to stay under 120,000 characters, since the Android share sheet fails on very large text.
- `src/log/share.ts` sends it to the share sheet (Copy, Drive, email, chat); in a browser it is copied to the clipboard instead. Entry points: Settings › Diagnostics (Share report, Clear log) and the error page after a failed scan.

## On-device assistant (Phase 2, first slice: built)

An offline chat assistant that explains the fault codes and live data from a scan. Nothing leaves the phone.

- **Runtime:** `llama.rn` (llama.cpp) running a quantized GGUF model. This replaced the Google AI Edge bridge named below, which has no React Native binding. iOS uses Metal; Android uses the CPU. It needs a development build, not Expo Go.
- **Models** (`src/ai/models.ts`): Gemma 3 1B Instruct Q4_K_M (about 769 MB) on phones with 3.5 GB RAM or more, otherwise Qwen 2.5 0.5B Instruct Q4_K_M (about 469 MB). Downloaded once on demand into the app's documents folder (`src/ai/modelStore.ts`); a file counts as ready only when its size matches. Not bundled in the app.
- **Grounding** (`src/ai/prompt.ts`): every question carries a system prompt plus the scan's facts (vehicle, each code with its explanation, causes and urgency from `dtc_codes.json`, and live readings). Only the last 6 messages are sent, so the 2,048-token context holds.
- **Scope:** the assistant answers only vehicle topics (fault codes, dashboard lights, sensors and live data, servicing, repairs, road safety). Two layers enforce it: the system prompt, and a one-word YES/NO topic check before each question (`isOnTopic` in `src/ai/llm.ts`). Messages containing a trouble code skip the check; a failed check lets the question through to the scoped prompt. A 1B model is not watertight against a determined user.
- **Saved chats** (`src/ai/chatHistory.ts`, `chatStore.ts`): AsyncStorage, one record per conversation under `ai.chat.<base>~<time>`. The base is `scan-<timestamp>`, `code-<CODE>` or `general`, so one scan or code can hold several conversations. At most 40 messages are kept per chat. Chats saved in the earlier formats (a bare array, no `~` suffix) still open.
- **Screens:** Ask AI tab in the bottom nav (general chat); "Ask AI about this scan" on the results page; "Ask AI about this code" in the code dialog (from Home and the Library, with a pre-filled question); Chats list (resume any conversation); Settings > Manage AI (model download and delete, device memory, delete all chats). The `+` beside the input starts a new conversation without deleting the old one.
- **Known library bug:** `expo-file-system` 58.0.13 throws "Cannot convert N to BigInt" for `File.size` and for download progress events. The code avoids both: sizes come from the legacy `getInfoAsync`, and download progress is polled instead of using `onProgress`.

### iOS build

iOS is now built (the Phase 1 PRD listed it as out of scope). Notes that matter when rebuilding:

- Run `expo run:ios --device <id>` with `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`, or CocoaPods fails with an encoding error.
- `plugins/withIosBuildFixes.js` (first in the `app.json` plugin list) removes the push entitlement that `expo-notifications` adds, because the app uses only local notifications and free Apple teams cannot sign the push capability, and raises old pod deployment targets to iOS 15.1, which Xcode 27 requires.
- `react-native-safe-area-context` supplies the iPhone notch and home-indicator insets.
- With a free Apple team the installed app expires after 7 days.

## Fault-code database (Phase 2)

The library grew from 209 hand-written codes to 9,533 by importing the open **OBDex** list (CC0, https://github.com/foerbsnavi/obdex: P0, P2, P3, B0, C0, U0 and U3 generic codes). Manufacturer-specific codes (P1xxx and similar) are deliberately not covered: no open list exists, and guessing a maker's meaning is worse than saying we do not know.

- **Build:** `npm run build:dtc -- <path to OBDex generic.min.json>` writes `assets/dtc.db` (about 3.9 MB; Node 24 or newer). It maps each OBDex entry (`src/dtc/importMap.ts`), then lets the 209 hand-written entries override. Re-run it and bump `DTC_DB_NAME` in `src/dtc/dtcSqlite.ts` whenever the database changes, so phones that already have the old copy fetch the new one.
- **Table `dtc`:** `code` (primary key), `short_description`, `explanation`, `likely_causes` (JSON list), `urgency`, `category`, plus `source` (`curated` or `imported`), `estimated`, `reviewed` and `plain` (each 0 or 1). Table `meta` holds the count and the credit line.
- **Plain words:** `src/dtc/plainWords.ts` turns technical shorthand into everyday words at build time (ECM becomes "engine computer", MIL becomes "check engine light", about 60 more) and cuts explanations to whole sentences within 320 characters. An entry still containing a shorthand the glossary does not know gets `plain = 0`; the app then shows a note and the button reads "Explain in simple words", which opens the assistant with a request for very simple wording.
- **Estimated urgency:** OBDex has no urgency, so `estimateUrgency` uses rules. Critical for faults that can stop or damage the engine or affect brakes, steering, gearbox or airbags (by title, and by safety wording in the description); Low only for emissions-only faults where the car is not expected to limp; Informational for reserved codes; everything else Moderate, never Low when unclear. Checked against the 209 hand-rated codes: 134 match exactly and the other 75 are rated more cautiously by the rules, none lower. The rules were tuned on those same 209, so they are probably less accurate on the rest; 1,250 imported codes come out Critical, 7,792 Moderate, 471 Low and 20 Informational. Estimated ratings are marked as such on screen and in the assistant's facts.
- **Review status:** only 3,000 of the 9,533 OBDex entries carry a review date. Unreviewed entries say so on screen ("has not been double-checked").
- **Lookup layer:** `src/dtc/dtcDatabase.ts` holds a swappable store. By default it uses the hand-written list (tests, web); `DtcDatabaseGate` copies the bundled database into place on first launch, opens it, and installs `createSqliteStore`. If the database fails to open, the app starts anyway with the hand-written list. Calls stay synchronous (`getFirstSync`, `getAllSync`); a search over all codes takes a few milliseconds. The library lists at most 150 matches and says how many more there are.
- **Codes we do not know:** a maker-specific code says the car's maker decides its meaning and, when the vehicle's make is known, names it (for example "ask a Honda workshop"). A standard code with no entry says there are no details yet.
- **Credit:** a line in the library footer credits OBDex (CC0 does not require this).
- **Tests:** `dtcSqlite.test.ts` runs the phone's queries against the real shipped `assets/dtc.db` using Node's built-in SQLite, including a check that no imported entry still contains shorthand the glossary covers.

## Scan progress in plain words

While a scan runs, the Home card lists the checks in order, each in everyday words: connecting to your scanner, waking up the car's computer, looking for problems, checking how the engine is doing. The current check explains what is happening and why; finished ones show a tick. The wording lives in `src/obd/scanSteps.ts`, and a test checks that no technical shorthand (OBD, ELM, PID, ECU, CAN and so on) reaches the screen. The assistant is likewise told to use simple everyday words and never leave an abbreviation unexplained.

## Full check upgrades (Phase 2)

Added as parallel pieces on shared extension points: the full-check result (`FullCheckResult` in `src/obd/fullScan.ts`) gained optional `mode06`, `vinInfo` and `extra` fields, and `DtcEntry` gained optional `fix_steps`, `diy`, `cost_inr` and `do_not_drive`. Saved checks without these still load. Both the shared text report and the result screen are built from registries, so a new section is one file plus one line: report sections in `src/report/sections/` (ordered by `order`, assembled in `index.ts`) and result cards in `src/ui/fullResultSections.tsx`.

- **Verdict** (`src/obd/fullVerdict.ts`): one answer for the whole check, a score and ranked findings. The code part reuses `verdict()` and `healthScore()` so it agrees with the quick scan; other rules cover MIL with no codes, permanent and pending codes, incomplete readiness monitors, fuel trims, coolant, battery voltage, and 12 groups of codes that usually share a cause. A Critical code can never give "safe". `contextFromFullCheck` in `src/ai/prompt.ts` builds the assistant's context from it; nothing calls it yet (no "Ask AI" button on the full check).
- **Mode 06** (`src/obd/mode06.ts`): on-board monitor test results with a "getting weak" flag when a pass is within 10% of its limit. Scaling uses the SAE J1979 unit and scaling table; an unknown scale keeps the raw value. Cars without Mode 06 report "not offered". Also reads ECU name and in-use performance counters (Mode 09), and five more freeze frame values; freeze frame is now read when the MIL is on even with no stored code.
- **VIN decode** (`src/vehicle/vinDecode.ts`, `wmi.json`): year, make and country on the device, with a check-digit result ("unverified" when it fails, since many makers do not use it). "Fill from VIN" fills empty vehicle fields only. An optional NHTSA lookup (`vinOnline.ts`) is off by default and sends only the VIN.
- **Fault-code help:** all 209 hand-written codes have fix steps, a do-it-yourself level and a do-not-drive decision; 188 have a rough rupee cost range. Imported codes get general guidance by rule (`src/dtc/derive.ts`), never a cost. The database build stores the new columns; the shipped `assets/dtc.db` still needs rebuilding and `DTC_DB_NAME` bumping (see above). The costs, steps and do-not-drive flags were written from general knowledge and need a mechanic's review.
- **Export** (`src/export/`): PDF and HTML report built from the same section list (a section with no HTML layout falls back to its text), shared with `expo-print` and `expo-sharing`. Offline; the VIN is included unless switched off.
- **Live data** (`src/live/`, `LiveScreen`): round-robin polling of up to 6 supported readings, gauges, a 60 s chart in `react-native-svg`, recording (5 sessions of up to 2,000 samples) and CSV sharing. The poller turns retries off, since a retried live value arrives stale. A scan started elsewhere while the screen is open is told the adapter is busy.
- **Resilience** (`src/obd/session.ts`, `scanError.ts`): `makeAsk` retries a read-only request once after a transient miss (never a clear); five new error kinds with plain-words text; protocol fallback through `ATTP` when auto-detect fails on a bus fault. The finer error kinds are recorded in the debug report but not thrown yet. The legacy quick scan keeps its own init and gets none of this.

Not yet done: units toggle (km/mi, °C/°F), a 0 to 100 km/h drive test, naming control units, and running the new screens on a device in light and dark theme.

## Extension points for Phase 2

- Chat UI slots onto the run details page and the code dialog, fed the same parsed DTCs and live PIDs as context for the Gemma model
- Native platform-channel bridge to Google AI Edge sits alongside `ble/` and `obd/` without touching them
- "Questions to ask your mechanic" per code, in line with the product goal of an informed owner
- iOS build mirrors the Android native bridge once the Android path is proven
- Classic Bluetooth (Android only) as a third transport behind the same interface
- Possible additions that were left out: scan trend charts, battery voltage and service reminders
