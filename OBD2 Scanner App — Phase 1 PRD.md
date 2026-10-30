# OBD2 Scanner App — Phase 1 PRD

Oct 28, 2026 · @Ajinkya Dharashive · Updated Oct 30, 2026 after the Phase 1 build and the first Phase 2 slice (see [Build status](#build-status) and [Remaining work](#remaining-work))

## Overview

Phase 1 delivers a working OBD2 diagnostics app: connect to an ELM327-compatible Bluetooth LE scanner (MODAXE V2.2), read stored fault codes and key live data, and show each code with a plain-English explanation and an urgency rating. It also keeps a scan history, a searchable library of fault codes and dashboard warning lights, and a local profile and vehicle records (more than one car). It connects over Bluetooth LE or WiFi and has a dark mode. After Phase 1, a first slice of Phase 2 added an offline AI assistant that explains a scan in everyday words, an iPhone build, and a much larger code library (see [Added after Phase 1](#added-after-phase-1)).

The app is named **Second Look**: a second opinion on your car before you approve a repair. The Android package ID and the iOS bundle ID are both `com.xenio.secondlook`. An earlier working name, KnowYourCar, was dropped because an App Store app of that name already exists (by Mustard New Media). The name still needs an availability check on the App Store, Google Play and a trademark search before release.

The app is built with React Native (Expo, TypeScript), not Flutter as first planned. A simulator mode runs the whole flow in a browser with no scanner or car, so everything except the real Bluetooth link can be tested on a PC.

## Product goal

The app exists so car owners and drivers understand their own car, and what a fault code or warning light actually means, instead of blindly trusting or agreeing with whatever a mechanic or service center tells them. Plain-English explanations, honest urgency ratings, likely causes, and a reference library are the product itself, not extras.

This shapes the content rules: be clear and non-alarmist, never overstate urgency to push a repair, and help the owner ask good questions.

## Goals

1. Connect to the MODAXE V2.2 scanner over BLE and read it within one tap.
2. Show every stored DTC with a plain-English explanation and an urgency level.
3. Ship a build that runs end-to-end on a real vehicle.
4. Let an owner look up any fault code or dashboard warning light on their own, offline.

## Target user

Car owners and drivers who want to understand a warning light's cause and urgency without a mechanic visit or manual code lookups. The first user is Ajinkya, who owns the car and the MODAXE scanner and builds the app himself.

## Functional requirements

| ID | Requirement | Priority | Status |
| --- | --- | --- | --- |
| FR1 | Scan for and list nearby BLE devices | Must | Built, needs real-device test |
| FR2 | Connect to the ELM327 adapter and run its AT init sequence | Must | Built, needs real-device test |
| FR3 | Read stored DTCs (Mode 03) | Must | Built; parser and simulator verified |
| FR4 | Look up each DTC in the local code database | Must | Done |
| FR5 | Display explanation and urgency level per DTC | Must | Done |
| FR6 | Read key live PIDs — RPM, coolant temp, speed (Mode 01) | Should | Built; parser and simulator verified |
| FR7 | Clear DTCs (Mode 04) | Should | Done; offered on the latest scan only |
| FR8 | Persist scan results locally | Should | Done; superseded by FR9 |
| FR9 | Keep a scan history; each run opens its own details | Should | Done (last 100 scans) |
| FR10 | Home dashboard: health score, last scan, live-data tiles, top codes | Should | Done |
| FR11 | Tap a code to see its details in a dialog | Should | Done |
| FR12 | Code library: search all fault codes, filter by urgency | Should | Built (9,533 codes; 209 hand-written); tested against the real database file, not yet seen on the phone |
| FR13 | Dashboard warning-lights guide with icons, meaning and what to do | Should | Done (20 lights) |
| FR14 | Local profile (name, optional email); no sign-in | Could | Done |
| FR15 | Vehicle details (nickname, year, make, model, optional chassis number and engine number) | Could | Done |
| FR16 | Simulator mode for testing without hardware | Should | Done (6 scenarios) |
| FR17 | Optional PUC and insurance expiry dates; a Home card for anything expired or due within 15 days | Should | Done |
| FR18 | Phone notification 15 days before each expiry | Should | Done; checked on the phone (Oct 29): the permission prompt appears on save and the reminder is scheduled for the right time. Not yet seen to fire |
| FR19 | Support multiple vehicles — add, edit, delete, and switch the active one | Should | Done; verified in Chrome |
| FR20 | Connect over WiFi as an alternative transport to BLE | Should | Built and in the Oct 29 Android build (the library linked); tested against a fake socket only, needs a WiFi adapter |
| FR21 | Dark mode: follow the phone, or choose Light or Dark in Settings | Should | Done; verified in Chrome and on the phone (Dark choice). The "System" setting follows the phone from the Oct 29 build on |
| FR22 | Diagnostic log and shareable report: record every adapter exchange and scan step, and share one text report (settings, recent scans, log) from Settings or the scan-error page | Should | Built and in the iPhone builds; the shared report has not been checked on a phone |
| FR23 | Offline AI assistant: answers questions about the car, grounded in the scan's codes and live readings, vehicle topics only, in everyday words | Should | Built; used on an iPhone. Not yet tried on Android |
| FR24 | Manage the on-device AI model: download it once, delete it, see storage and device memory | Should | Built; the download has been used on an iPhone, the Manage AI page itself has not been checked separately |
| FR25 | Saved chats: one list of every conversation, resume any of them, start a new one without losing the old | Should | Built; reported working on an iPhone |
| FR26 | While a scan runs, show each check in everyday words, with what is happening and why | Should | Built and tested; not yet seen on the phone |
| FR27 | Code details in everyday words, with notes where a rating is an estimate or the wording has not been double-checked | Should | Built and tested; not yet seen on the phone |

## DTC database and explanations

Bundled locally — a SQLite database shipped with the app, no network call to resolve a code. Each entry: code, short description, plain-English explanation, likely causes, an urgency level, and a category, plus whether it was hand-written or imported, whether its urgency is an estimate, and whether its wording is fully in everyday words.

Scope: generic SAE codes (P0, P2, P3, B0, C0, U0, U3). The database has **9,533 codes**: the 209 hand-written P0xxx entries below, plus 9,324 imported from the open OBDex list (CC0). Imported entries are put into everyday words when the database is built, and their urgency is estimated by rules that lean cautious (see the design doc); the app says so on each one. Manufacturer-specific codes (P1xxx and similar) are still not covered, because no open list of them exists; the app says plainly that the maker decides what they mean and names the vehicle's make. The 209 hand-written codes were written first (target was about 200–300), covering fuel and air metering, oxygen sensors, misfires, ignition, valve timing, fuel system, turbo, EGR, catalyst, EVAP, cooling, idle and speed, electrical, computer, and transmission. By urgency: 47 Critical, 97 Moderate, 46 Low, 19 Informational. The long tail of rare generic codes is covered by the imported list.

The urgency ratings and explanations of the 209 hand-written codes were drafted by Claude and need a review by someone who knows cars before release. The 9,324 imported codes need the same: their ratings are rule-based estimates, and only 3,000 of the imported entries were reviewed by the open list's own authors. A wrong rating works directly against the product goal.

| Urgency | Meaning | Example |
| --- | --- | --- |
| Critical | Stop driving / safety risk | P0300 — random/multiple misfire |
| Moderate | Get it serviced within days | P0171 — system too lean (bank 1) |
| Low | Monitor, not urgent | P0420 — catalyst efficiency below threshold |
| Informational | Emissions/sensor note, no drivability impact | P0441 — EVAP system incorrect purge flow |

## Added after Phase 1

These were not in the Phase 1 plan. They are built and tested in code; what has and has not been seen on a real phone is in [Build status](#build-status).

**Offline AI assistant.** A chat that explains fault codes, dashboard lights, sensors and live data, servicing, repairs and road safety for the owner's own car. It runs entirely on the phone, so nothing a user types leaves the device.
- It uses a small downloaded model: Gemma 3 1B (about 770 MB) on phones with 3.5 GB of memory or more, otherwise Qwen 2.5 0.5B (about 490 MB). The model is not bundled; the owner downloads it once, on purpose, from Settings › Manage AI or the chat screen, and can delete it there.
- Every answer is based on the facts from the scan (each code with its explanation, causes and urgency, plus the live readings). Where a rating is only an estimate, the assistant is told so.
- It answers vehicle topics only. A yes/no check before each question and the system prompt both enforce this; a small model can still be talked around by a determined user, so it is a guard rail, not a guarantee.
- It is told to use simple everyday words, to never leave an abbreviation unexplained, and to say what a fault means for the driver first.
- Entry points: an Ask AI tab in the bottom bar, "Ask AI about this scan" on the results page, and "Ask AI about this code" (or "Explain in simple words" for a code with technical wording) in the code dialog.
- Chats are saved on the device: one list of every conversation, resume any of them, start a new one without losing the old.

**iPhone build.** The app runs on an iPhone (developer build, free Apple team, so it expires after 7 days; a paid account is needed for anything longer or for TestFlight). The iPhone layout respects the notch and home indicator.

**Larger code library.** 9,533 generic codes instead of 209, from the open OBDex list (CC0) with the hand-written entries kept on top; see the DTC section above.

**Plain-words rule.** The goal is that an owner can always tell what is happening and what a code means without knowing car shorthand. It applies to the scan progress messages, to code explanations (technical shorthand is replaced when the database is built), and to the assistant's answers.

## Dashboard warning lights

A reference guide of 20 common warning lights (check engine, oil pressure, coolant temperature, battery, brake, ABS, airbag, tire pressure, traction control, low fuel, diesel glow plug and particulate filter, and more). Each has an icon, a colour (red, amber, blue), a level (stop safely, check soon, info), what it means, and what to do. The icons come from the Material Design Icons set (Apache-2.0), which follows the shapes used on real instrument clusters. Real symbols still vary a little by manufacturer, and the app says to check the owner's manual.

## Renewal reminders

The vehicle record can hold a PUC expiry date and an insurance expiry date, both optional, typed as DD/MM/YYYY. The app reminds the owner 15 days before each expires:

- **On Home:** a "Needs renewing" card lists any document that is expired or expires within 15 days, most urgent first. It works with no extra permissions.
- **As a phone notification:** one notification per document at 9:00 on the day 15 days before expiry. If saved when already inside the 15 days, it goes out at the next 9:00 while the document has not yet expired. Expired documents get no notification, since Home already shows them. Notification permission is requested only when the user saves a date, and the screen says plainly if notifications are off or unavailable.

Chassis and engine numbers are free text, upper-cased with spaces and symbols removed, with no strict format check, because the formats differ widely between makes and countries. An older saved VIN carries over into the chassis number.

## Non-functional requirements

- Works offline. The only network use is the one-time download of the AI model, started by the owner on purpose; no account is needed and nothing is uploaded (fonts and the code database are bundled)
- Handles a BLE drop and reconnect without crashing
- Android is the main target. An iPhone build also exists (see Added after Phase 1); neither has yet been run against a real car
- DTC database adds under 5 MB to app size (it is about 3.9 MB). The AI model is not part of the app size: it is a separate 0.5–0.8 GB download
- Profile, vehicle and scan history are stored on the device only; no accounts and no authentication

## Out of scope (still)

- Manufacturer-specific (P1xxx) codes (no open list exists; the app says the maker decides what they mean)
- Trend charts over time (a plain scan history list is in scope)
- Sign-in, accounts or cloud sync
- Battery voltage, service-due reminders and live-data sparklines from the reference design
- "Questions to ask your mechanic" guidance per code (discussed, deferred)

## Success criteria

- The app connects to the MODAXE scanner and reads at least one real DTC from a live vehicle
- Every generic P0xxx code returned maps to an explanation and urgency level — no unhandled "unknown code"
- The build runs a full scan cycle on an Android device without crashing

Status on Oct 30: the first is not met (never run against a real car). The second is met by the larger code library, and a code we have no details for now says so in plain words. The third is not met on Android; a simulated scan has run on an iPhone.

## Flexibility additions (built)

Three additions beyond the first Phase 1 build, aimed at making the app flexible rather than hard-coded to one car and one adapter:

**Multiple vehicles** — the single stored vehicle became a list; the owner can add, edit, delete, and switch the active one. Home, the health score and new scans key off the active vehicle; History can show all vehicles or filter to one. Renewal notifications and the Home "Needs renewing" card cover every vehicle, not just the active one, so a reminder doesn't go silent when another car is selected. The Home vehicle chip opens a picker when there is more than one vehicle. An existing single vehicle (and any earlier scans) carries over automatically. Deleting a vehicle keeps its past scans in History.

**Transport layer — WiFi added** — the BLE transport already sat behind an interface, so WiFi is a second implementation: a plain TCP connection to the adapter's address (default 192.168.0.10:35000, editable). The phone must join the adapter's WiFi network first and has no internet while connected. Classic Bluetooth (Android only) remains a further option. Bluetooth MFi — the iOS-only path for a couple of premium licensed adapters — is deprioritized: it needs real native work and a licensing relationship tied to specific hardware, for narrow benefit.

**Dark mode** — a dark colour scheme for every screen. Settings › Appearance offers System, Light and Dark; the choice is remembered on the device.

## Build status

| Area | State |
| --- | --- |
| Parser, simulator, DTC database, scan flow, history, library, settings | Done; 405 automated tests and the type-check pass |
| Offline AI assistant, Manage AI, saved chats | Built; on an iPhone the model downloaded, loaded and answered, and saved chats were reported working. Not yet tried on Android |
| Larger code library (9,533 codes), plain-words scan steps, trust notes, maker-specific code message | Built and tested against the real database file; not yet seen on the phone, because the iPhone was offline when the build was due |
| iPhone build | Builds and installs with a free Apple team (expires after 7 days). Layout fix for the notch is in the latest code; needs a look on the phone |
| Multiple vehicles and dark mode | Done; verified in Chrome (add, switch, history filter, renewals across vehicles, theme switch) |
| App icon, splash screen, favicon | Done from the Second Look logo; Done from the Second Look logo; confirmed in the Oct 29 build (launcher name and icon, in-app logo) |
| WiFi transport | Written and unit-tested against a fake adapter socket; in the Oct 29 build and the WiFi screen opens on the phone; never run against a real adapter |
| Full flow in the simulator (Chrome) | Verified, including all six scenarios, Clear codes and persistence |
| Real BLE link to the MODAXE | Written, not yet run. Needs a phone build (Android or the iPhone) and the scanner in a car |
| Success criteria on a real vehicle | Not yet met |
| Android hardware back button | Checked on the phone: Settings returns to Home |
| Renewal dates, validation and the Home card | Done; verified in Chrome and on an Android phone |
| Phone notifications for renewals | Checked on the phone: permission prompt on save, and a reminder scheduled for 9:00 the next day for a PUC date 10 days out (the 15-day point had passed). The notification itself has not yet been seen to fire |

## Risks and assumptions

- Risk: the MODAXE's exact BLE service/characteristic UUIDs are unknown. Mitigation: the transport picks a writable and a notifiable characteristic automatically (it prefers a single UART-style characteristic that does both). This is unverified on the real device; nRF Connect remains the fallback.
- Risk: Bluetooth has not been tested against the real scanner. The iPhone build includes Bluetooth, so it can be tried there now; for Android the options are an EAS cloud build (needs a free Expo account) or a local Android SDK. An iPhone EAS build is not possible without a paid Apple developer account; local Xcode builds work.
- Risk: urgency ratings and explanations are unreviewed (see above).
- Risk: the health score on Home is a simple estimate, not a manufacturer metric. It starts at 100 and subtracts 25 per Critical code, 10 per Moderate, 4 per Low and 1 per Informational, down to 0.
- Risk: a few dashboard icons are the closest available match, not the exact standard symbol: the transmission temperature light uses a car-with-gear icon, the diesel glow plug uses a heat icon, and the diesel particulate filter uses a smoke icon.
- Assumption: a live vehicle and the scanner are both available for testing.
- Assumption: an Android test device is available. (An iPhone is available and in use.)
- Risk: the MODAXE V2.2 is a Bluetooth adapter, so the WiFi path can't be tried with it. Until a WiFi adapter is tested, WiFi is checked only against a fake socket, and its port and address defaults are assumptions based on common adapters.
- Note: the TCP library (`react-native-tcp-socket`) built and linked in the Oct 29 Android build. A scan over it is still untested.
- Risk: the imported code ratings are estimates and 6,533 of the 9,533 OBDex entries were never reviewed by its authors. The app says so on each one, but a person who knows cars should still review at least the Critical and Low ones. The rules never rated a code lower than the owner's hand ratings on the 209 hand-written codes, but they were tuned on those same codes.
- Risk: the assistant is a 1 billion parameter model. It can give a wrong or vague answer, and its topic guard can be talked around. Answers are based on the scan facts and say "not sure" when the facts do not cover a question, but they are not a mechanic's opinion.
- Risk: the AI model downloads from huggingface.co, and the file addresses could change; the download also needs 0.8 GB of free space and about 3.5 GB of phone memory for the larger model.
- Risk: `expo-file-system` 58.0.13 has a bug that makes file sizes and download progress fail. The app works around it, so that workaround should be revisited when the library is updated.
- Note: the open OBDex list is credited in the code library footer. CC0 does not require this.

## Remaining work

Not done, in rough order of importance:

1. **Test on a real car.** Run a scan against the MODAXE over Bluetooth, on the iPhone build or an Android build. This is the first success criterion and the biggest unknown.
2. **Build and run on Android**, the stated target: the full scan cycle, and the assistant (model load speed and memory on a mid-range phone).
3. **Try WiFi against a real WiFi adapter.** The MODAXE is Bluetooth only.
4. **Confirm a renewal notification actually fires**, and check the shared diagnostic report on a phone.
5. **Have someone who knows cars review the ratings**, starting with Critical and Low.
6. **Release chores:** check the name "Second Look" on the App Store, Google Play and trademark searches; a paid Apple developer account for builds that last longer than 7 days.
7. **Deferred ideas:** "questions to ask your mechanic" for each code, trend charts over time, battery voltage and service reminders, live-data graphs, accounts and sync, Classic Bluetooth (Android only), and manufacturer-specific codes if a licensed source is ever found.
