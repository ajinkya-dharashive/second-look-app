# OBD2 Scanner App — Phase 1 PRD

Oct 28, 2026 · @Ajinkya Dharashive · Updated after the Phase 1 build (see [Build status](#build-status))

## Overview

Phase 1 delivers a working OBD2 diagnostics app: connect to an ELM327-compatible Bluetooth LE scanner (MODAXE V2.2), read stored fault codes and key live data, and show each code with a plain-English explanation and an urgency rating. It also keeps a scan history, a searchable library of fault codes and dashboard warning lights, and a local profile and vehicle records (more than one car). It connects over Bluetooth LE or WiFi and has a dark mode. No AI chat yet — that is Phase 2.

The app is named **Second Look**: a second opinion on your car before you approve a repair. The Android package ID is `com.xenio.secondlook`. An earlier working name, KnowYourCar, was dropped because an App Store app of that name already exists (by Mustard New Media). The name still needs an availability check on the App Store, Google Play and a trademark search before release.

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
| FR12 | Code library: search all fault codes, filter by urgency | Should | Done (209 codes) |
| FR13 | Dashboard warning-lights guide with icons, meaning and what to do | Should | Done (20 lights) |
| FR14 | Local profile (name, optional email); no sign-in | Could | Done |
| FR15 | Vehicle details (nickname, year, make, model, optional chassis number and engine number) | Could | Done |
| FR16 | Simulator mode for testing without hardware | Should | Done (6 scenarios) |
| FR17 | Optional PUC and insurance expiry dates; a Home card for anything expired or due within 15 days | Should | Done |
| FR18 | Phone notification 15 days before each expiry | Should | Done; checked on the phone (Oct 29): the permission prompt appears on save and the reminder is scheduled for the right time. Not yet seen to fire |
| FR19 | Support multiple vehicles — add, edit, delete, and switch the active one | Should | Done; verified in Chrome |
| FR20 | Connect over WiFi as an alternative transport to BLE | Should | Built and in the Oct 29 Android build (the library linked); tested against a fake socket only, needs a WiFi adapter |
| FR21 | Dark mode: follow the phone, or choose Light or Dark in Settings | Should | Done; verified in Chrome and on the phone (Dark choice). The "System" setting follows the phone from the Oct 29 build on |
| FR22 | Diagnostic log and shareable report: record every adapter exchange and scan step, and share one text report (settings, recent scans, log) from Settings or the scan-error page | Should | Built; 308 tests pass. Needs a new build to reach the phone |

## DTC database and explanations

Bundled locally — a JSON asset shipped with the app, no network call to resolve a code. Each entry: code, short description, plain-English explanation, likely causes, an urgency level, and a category.

Scope: generic SAE P0xxx codes only. The database now has **209 codes** (target was about 200–300), covering fuel and air metering, oxygen sensors, misfires, ignition, valve timing, fuel system, turbo, EGR, catalyst, EVAP, cooling, idle and speed, electrical, computer, and transmission. By urgency: 47 Critical, 97 Moderate, 46 Low, 19 Informational. Manufacturer-specific P1xxx codes and the long tail of rare P0xxx codes expand later.

The urgency ratings and explanations were drafted by Claude and need a review by someone who knows cars before release. A wrong rating works directly against the product goal.

| Urgency | Meaning | Example |
| --- | --- | --- |
| Critical | Stop driving / safety risk | P0300 — random/multiple misfire |
| Moderate | Get it serviced within days | P0171 — system too lean (bank 1) |
| Low | Monitor, not urgent | P0420 — catalyst efficiency below threshold |
| Informational | Emissions/sensor note, no drivability impact | P0441 — EVAP system incorrect purge flow |

## Dashboard warning lights

A reference guide of 20 common warning lights (check engine, oil pressure, coolant temperature, battery, brake, ABS, airbag, tire pressure, traction control, low fuel, diesel glow plug and particulate filter, and more). Each has an icon, a colour (red, amber, blue), a level (stop safely, check soon, info), what it means, and what to do. The icons come from the Material Design Icons set (Apache-2.0), which follows the shapes used on real instrument clusters. Real symbols still vary a little by manufacturer, and the app says to check the owner's manual.

## Renewal reminders

The vehicle record can hold a PUC expiry date and an insurance expiry date, both optional, typed as DD/MM/YYYY. The app reminds the owner 15 days before each expires:

- **On Home:** a "Needs renewing" card lists any document that is expired or expires within 15 days, most urgent first. It works with no extra permissions.
- **As a phone notification:** one notification per document at 9:00 on the day 15 days before expiry. If saved when already inside the 15 days, it goes out at the next 9:00 while the document has not yet expired. Expired documents get no notification, since Home already shows them. Notification permission is requested only when the user saves a date, and the screen says plainly if notifications are off or unavailable.

Chassis and engine numbers are free text, upper-cased with spaces and symbols removed, with no strict format check, because the formats differ widely between makes and countries. An older saved VIN carries over into the chassis number.

## Non-functional requirements

- Works fully offline — no network call anywhere in Phase 1 (fonts are bundled, not downloaded)
- Handles a BLE drop and reconnect without crashing
- Android is the target; React Native keeps the code structured for an iOS build later
- DTC database adds under 5 MB to app size (it is about 57 KB)
- Profile, vehicle and scan history are stored on the device only; no accounts and no authentication

## Out of scope for Phase 1

- AI chat / Google AI Edge integration (Phase 2)
- iOS build (structured for it, not built yet)
- Manufacturer-specific (P1xxx) codes
- Trend charts over time (a plain scan history list is in scope)
- Sign-in, accounts or cloud sync
- Battery voltage, service-due reminders and live-data sparklines from the reference design
- "Questions to ask your mechanic" guidance per code (discussed, deferred)

## Success criteria

- The app connects to the MODAXE scanner and reads at least one real DTC from a live vehicle
- Every generic P0xxx code returned maps to an explanation and urgency level — no unhandled "unknown code"
- The build runs a full scan cycle on an Android device without crashing

## Flexibility additions (built)

Three additions beyond the first Phase 1 build, aimed at making the app flexible rather than hard-coded to one car and one adapter:

**Multiple vehicles** — the single stored vehicle became a list; the owner can add, edit, delete, and switch the active one. Home, the health score and new scans key off the active vehicle; History can show all vehicles or filter to one. Renewal notifications and the Home "Needs renewing" card cover every vehicle, not just the active one, so a reminder doesn't go silent when another car is selected. The Home vehicle chip opens a picker when there is more than one vehicle. An existing single vehicle (and any earlier scans) carries over automatically. Deleting a vehicle keeps its past scans in History.

**Transport layer — WiFi added** — the BLE transport already sat behind an interface, so WiFi is a second implementation: a plain TCP connection to the adapter's address (default 192.168.0.10:35000, editable). The phone must join the adapter's WiFi network first and has no internet while connected. Classic Bluetooth (Android only) remains a further option. Bluetooth MFi — the iOS-only path for a couple of premium licensed adapters — is deprioritized: it needs real native work and a licensing relationship tied to specific hardware, for narrow benefit.

**Dark mode** — a dark colour scheme for every screen. Settings › Appearance offers System, Light and Dark; the choice is remembered on the device.

## Build status

| Area | State |
| --- | --- |
| Parser, simulator, DTC database, scan flow, history, library, settings | Done; 308 automated tests and the type-check pass |
| Multiple vehicles and dark mode | Done; verified in Chrome (add, switch, history filter, renewals across vehicles, theme switch) |
| App icon, splash screen, favicon | Done from the Second Look logo; Done from the Second Look logo; confirmed in the Oct 29 build (launcher name and icon, in-app logo) |
| WiFi transport | Written and unit-tested against a fake adapter socket; in the Oct 29 build and the WiFi screen opens on the phone; never run against a real adapter |
| Full flow in the simulator (Chrome) | Verified, including all six scenarios, Clear codes and persistence |
| Real BLE link to the MODAXE | Written, not yet run. Needs an Android build on a phone |
| Success criteria on a real vehicle | Not yet met |
| Android hardware back button | Checked on the phone: Settings returns to Home |
| Renewal dates, validation and the Home card | Done; verified in Chrome and on an Android phone |
| Phone notifications for renewals | Checked on the phone: permission prompt on save, and a reminder scheduled for 9:00 the next day for a PUC date 10 days out (the 15-day point had passed). The notification itself has not yet been seen to fire |

## Risks and assumptions

- Risk: the MODAXE's exact BLE service/characteristic UUIDs are unknown. Mitigation: the transport picks a writable and a notifiable characteristic automatically (it prefers a single UART-style characteristic that does both). This is unverified on the real device; nRF Connect remains the fallback.
- Risk: there is no way to test Bluetooth until an Android build exists. Options: an EAS cloud build (needs a free Expo account, no local SDK) or a local Android SDK.
- Risk: urgency ratings and explanations are unreviewed (see above).
- Risk: the health score on Home is a simple estimate, not a manufacturer metric. It starts at 100 and subtracts 25 per Critical code, 10 per Moderate, 4 per Low and 1 per Informational, down to 0.
- Risk: a few dashboard icons are the closest available match, not the exact standard symbol: the transmission temperature light uses a car-with-gear icon, the diesel glow plug uses a heat icon, and the diesel particulate filter uses a smoke icon.
- Assumption: a live vehicle and the scanner are both available for testing.
- Assumption: an Android test device is available.
- Risk: the MODAXE V2.2 is a Bluetooth adapter, so the WiFi path can't be tried with it. Until a WiFi adapter is tested, WiFi is checked only against a fake socket, and its port and address defaults are assumptions based on common adapters.
- Note: the TCP library (`react-native-tcp-socket`) built and linked in the Oct 29 Android build. A scan over it is still untested.
