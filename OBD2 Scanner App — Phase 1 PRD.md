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
- Android is the main target. An iPhone build also exists (see Added after Phase 1). The iPhone build has been run against two real cars over Bluetooth (Nov 2026); the Android phone still carries an older build and has not
- Only one thing may use the adapter at a time (a scan, the battery check, the full check, the other-car-computers scan or Clear codes); a second request is refused with a plain message instead of opening a second connection
- Leaving a scan screen stops the scan and lets go of the adapter
- Failures say why in plain words: no Bluetooth permission, Bluetooth switched off or not allowed, adapter not found, adapter not answering, car not reachable, link lost, or another check still running
- DTC database adds under 5 MB to app size (it is about 3.9 MB). The AI model is not part of the app size: it is a separate 0.5–0.8 GB download
- Profile, vehicle and scan history are stored on the device only; no accounts and no authentication

## Out of scope (still)

- Manufacturer-specific (P1xxx) codes (no open list exists; the app says the maker decides what they mean)
- Trend charts over time (a plain scan history list is in scope)
- Sign-in, accounts or cloud sync
- Live-data sparklines from the reference design (battery voltage and service reminders are built; see Phase 3)
- "Questions to ask your mechanic" guidance per code (discussed, deferred)

## Success criteria

- The app connects to the MODAXE scanner and reads at least one real DTC from a live vehicle
- Every generic P0xxx code returned maps to an explanation and urgency level — no unhandled "unknown code"
- The build runs a full scan cycle on an Android device without crashing

Status on Nov 9: the first is partly met (the app connects to the MODAXE and scans real cars, but neither had a stored code to read).

Earlier status, Oct 30: the first was not met (never run against a real car). The second is met by the larger code library, and a code we have no details for now says so in plain words. The third is not met on Android; a simulated scan has run on an iPhone.

## Flexibility additions (built)

Three additions beyond the first Phase 1 build, aimed at making the app flexible rather than hard-coded to one car and one adapter:

**Multiple vehicles** — the single stored vehicle became a list; the owner can add, edit, delete, and switch the active one. Home, the health score and new scans key off the active vehicle; History can show all vehicles or filter to one. Renewal notifications and the Home "Needs renewing" card cover every vehicle, not just the active one, so a reminder doesn't go silent when another car is selected. The Home vehicle chip opens a picker when there is more than one vehicle. An existing single vehicle (and any earlier scans) carries over automatically. Deleting a vehicle keeps its past scans in History.

**Full check and Other car computers in History (10 Nov 2026)** — every finished Full check and other-computers scan is saved (separate storage key `obd.checks`, newest 30, included in backup, restore and wipe) and listed in History beside standard scans, with filters for Scans, Full checks and Other computers. Opening one shows the same layout as right after the run. In both result views the Share report button is at the top and sections open and close (sections that hold faults start open; Expand all / Collapse all). A stopped scan that found nothing is not saved.

**Transport layer — WiFi added** — the BLE transport already sat behind an interface, so WiFi is a second implementation: a plain TCP connection to the adapter's address (default 192.168.0.10:35000, editable). The phone must join the adapter's WiFi network first and has no internet while connected. Classic Bluetooth (Android only) remains a further option. Bluetooth MFi — the iOS-only path for a couple of premium licensed adapters — is deprioritized: it needs real native work and a licensing relationship tied to specific hardware, for narrow benefit.

**Dark mode** — a dark colour scheme for every screen. Settings › Appearance offers System, Light and Dark; the choice is remembered on the device.

## Build status

| Area | State |
| --- | --- |
| Parser, simulator, DTC database, scan flow, history, library, settings | Done; 678 automated tests and the type-check pass (Nov 2026) |
| Offline AI assistant, Manage AI, saved chats | Built; on an iPhone the model downloaded, loaded and answered, and saved chats were reported working. Not yet tried on Android |
| Larger code library (9,533 codes), plain-words scan steps, trust notes, maker-specific code message | Built and tested against the real database file; not yet seen on the phone, because the iPhone was offline when the build was due |
| Phase 3, Slice 1: "what should I do now?" verdict, code history, service log with reminders | Built and tested (507 tests); checked in the browser build with seeded scans, jobs and a bill photo. Not yet seen on a phone. Taking a photo, the camera permission and the date reminders as phone notifications are unchecked (they need a new native build) |
| Phase 3, Slice 2: backup and restore, documents photos, tyre and battery age, battery check, freeze-frame and pending codes | Built and tested (548 tests); checked in the browser build (scan with freeze frame and pending code, three-reading battery check, parts age, documents screen, restore from a backup file). Not yet seen on a phone: the share sheet and file picker, camera, and whether real cars answer the freeze-frame, pending-code and voltage requests (they need new native modules and a real car) |
| iPhone build | Builds and installs with a free Apple team (expires after 7 days). Layout fix for the notch is in the latest code; needs a look on the phone |
| Multiple vehicles and dark mode | Done; verified in Chrome (add, switch, history filter, renewals across vehicles, theme switch) |
| App icon, splash screen, favicon | Done from the Second Look logo; Done from the Second Look logo; confirmed in the Oct 29 build (launcher name and icon, in-app logo) |
| WiFi transport | Written and unit-tested against a fake adapter socket; in the Oct 29 build and the WiFi screen opens on the phone; never run against a real adapter |
| Full flow in the simulator (Chrome) | Verified, including all six scenarios, Clear codes and persistence |
| Real BLE link to the MODAXE | Run on the iPhone against two real cars (Nov 2026): connects, picks the right serial line, reads the standard codes (none found on either car) and the battery voltage. Not yet run from Android |
| Success criteria on a real vehicle | Connection and a full standard scan met; reading at least one real stored code is not yet met (neither test car had one) |
| Android hardware back button | Checked on the phone: Settings returns to Home |
| Renewal dates, validation and the Home card | Done; verified in Chrome and on an Android phone |
| Phone notifications for renewals | Checked on the phone: permission prompt on save, and a reminder scheduled for 9:00 the next day for a PUC date 10 days out (the 15-day point had passed). The notification itself has not yet been seen to fire |

## Risks and assumptions

- Risk: the MODAXE's exact BLE service/characteristic UUIDs are unknown. Mitigation: the transport picks a writable and a notifiable characteristic automatically (it prefers a single UART-style characteristic that does both). This is unverified on the real device; nRF Connect remains the fallback.
- Risk: Bluetooth has not been tested against the real scanner. The iPhone build includes Bluetooth, so it can be tried there now; for Android the options are an EAS cloud build (needs a free Expo account) or a local Android SDK. An iPhone EAS build is not possible without a paid Apple developer account; local Xcode builds work.
- Risk: urgency ratings and explanations are unreviewed (see above).
- Risk: the health score on Home is a simple estimate, not a manufacturer metric. It starts at 100 and subtracts 25 per Critical code, 10 per Moderate, 4 per Low and 1 per Informational, down to 0.
- Risk: a few dashboard icons are the closest available match, not the exact standard symbol: the transmission temperature light uses a car-with-gear icon, the diesel glow plug is drawn as a two-loop coil (the shape on real dashboards), and the diesel particulate filter uses a smoke icon.
- Assumption: a live vehicle and the scanner are both available for testing.
- Assumption: an Android test device is available. (An iPhone is available and in use.)
- Risk: the MODAXE V2.2 is a Bluetooth adapter, so the WiFi path can't be tried with it. Until a WiFi adapter is tested, WiFi is checked only against a fake socket, and its port and address defaults are assumptions based on common adapters.
- Note: the TCP library (`react-native-tcp-socket`) built and linked in the Oct 29 Android build. A scan over it is still untested.
- Risk: the imported code ratings are estimates and 6,533 of the 9,533 OBDex entries were never reviewed by its authors. The app says so on each one, but a person who knows cars should still review at least the Critical and Low ones. The rules never rated a code lower than the owner's hand ratings on the 209 hand-written codes, but they were tuned on those same codes.
- Risk: the assistant is a 1 billion parameter model. It can give a wrong or vague answer, and its topic guard can be talked around. Answers are based on the scan facts and say "not sure" when the facts do not cover a question, but they are not a mechanic's opinion.
- Risk: the AI model downloads from huggingface.co (public repos of ggml-org and Qwen), the only source, each link pinned to a specific commit of its repo (so the owner re-uploading or renaming a file cannot change it). If Hugging Face is down or the owner replaces or renames a file, the download fails with a plain message (a size check rejects a changed file, so nothing is corrupted). Checked Nov 2026: all three pinned links work and match the expected sizes. Not yet done: a second mirror, and resumable downloads (a dropped connection restarts from 0%). The download also needs 0.8 GB of free space and about 3.5 GB of phone memory for the larger model.
- Risk: `expo-file-system` 58.0.13 has a bug that makes file sizes and its new progress event fail. The app reads sizes through the library's older API and downloads with the older resumable download call, which reports progress (Nov 2026: the progress bar used to stay at 0% because the system writes the download to a temporary file first). Revisit when the library is updated.
- Note: the open OBDex list is credited in the code library footer. CC0 does not require this.

## Remaining work

Not done, in rough order of importance:

1. **Test more on a real car.** The standard scan and battery check work on two real cars. Still to do: a car that has a stored code, the Full check, and the other-car-computers scan (the 2016 Honda City: which addresses answer, whether faults list through the standard request, the code format).
2. **Rebuild and run on Android**, the stated target. The phone has an older build without the Bluetooth fix, the Full check, the car-computers scan or the other fixes of Nov 2026. Needs a new cloud build (about 20 minutes on the free queue) and a run of the full scan cycle and the assistant.
3. **Try WiFi against a real WiFi adapter.** The MODAXE is Bluetooth only.
4. **Confirm a renewal notification actually fires**, and check the shared diagnostic report on a phone.
5. **Have someone who knows cars review the ratings**, starting with Critical and Low.
6. **Release chores:** check the name "Second Look" on the App Store, Google Play and trademark searches; a paid Apple developer account for builds that last longer than 7 days.
7. **Deferred ideas:** accounts and sync, Classic Bluetooth (Android only), and manufacturer-specific codes if a licensed source is ever found. The other earlier ideas (mechanic questions, trends over time, battery voltage, service reminders, live-data graphs) now sit in the Phase 3 proposal below.

## Phase 3 proposal: vehicle management and smarter diagnostics

Status: Slice 1 built (see Build status); Slices 2 and 3 proposed, not started. Scope rule: everything stays about owning, maintaining and diagnosing a vehicle. It works offline, keeps data on the phone, and explains things in plain words (see the plain-words rule above).

### Slice 1 (built)

These build on data the app already stores, so they carry the least risk.

- **Vehicle health history.** Show each vehicle's scans as a timeline and mark each code as new, recurring or gone. Example: "P0420 first seen 12 Oct, gone 20 Oct, back today". Recurring codes are the most useful thing to tell a mechanic.
- **"What should I do now?" card.** After a scan, one plain verdict: safe to drive, drive carefully to a workshop, or stop now, with the reason. It comes from the worst urgency found and is labelled as an estimate, as the ratings are.
- **Service log and reminders.** Record oil, tyres, brakes, battery and similar jobs, with date, kilometres and cost. Remind by date or distance, reusing the renewal reminder system (Home card plus phone notification).

### Slice 2

- **Freeze-frame data.** Read what the engine was doing when a code was stored, and explain it in plain words.
- **Readiness check.** A pass or fail list of the emissions self-tests, shown as "ready for the inspection test".
- **Battery and charging check.** Battery voltage at rest and with the engine running, to flag a weak battery or alternator.
- **Share with a mechanic.** A one-page summary (codes, readings, history, assistant notes), built on the existing shareable report.
- **Questions to ask your mechanic**, per code.

### Slice 3 (needs a real-car test first)

- **Live dashboard** with readings that update (engine speed, temperature, speed, battery voltage, fuel trims) and a short record-and-replay for a test drive. How well it works depends on the adapter's speed, which is not yet known.
- **Fuel and odometer log** with fuel economy and cost per kilometre.
- **Repair cost range** per code, labelled as a rough estimate.

### Assistant additions

- Let the assistant read the vehicle's scan history and service log, so it can say when the last oil change was.
- Quick questions: "Is it safe to drive?" and "What should I tell the mechanic?"

### Out of scope for Phase 3

- Coding, tuning or changing any setting in the car: it carries real risk.
- Accounts, cloud sync and social features: they bring privacy and support duties that do not fit an offline app.

### Decisions made for Slice 1

- Bottom navigation has three buttons: Ask AI, Home (centre) and Settings. Scan history moved into Settings; the Service log has a Home row that is always visible, and the Code library opens on Dashboard lights.
- Each service job can hold up to 3 bill photos (take one with the camera or choose one from the library). They are copied into the app's own storage, shown as thumbnails on the job, deleted with the job or its vehicle, never included in the shared report and never uploaded. This adds the `expo-image-picker` native module, so it needs a new phone build.
- Service reminders work by date and by distance. The owner types the odometer (in Vehicle details, or when logging a job); a job logged at a higher reading raises it. A distance reminder shows on Home 500 km before the job is due; only date reminders are sent as phone notifications, because a distance cannot be scheduled.
- The health score follows the verdict: a Critical code caps it at 40, a Moderate code at 80, so the two never disagree.
- Deleting a vehicle also deletes its service log (past scans stay in History, as before).

- The registration number (number plate) is required to save the vehicle form, and is the first field when adding a vehicle. Vehicles saved earlier keep working everywhere; Home shows "Add registration number" under their name until it is added. It is shown on Home and in the vehicle lists, and is left out of the shared report.
- Fines, pollution certificate and FASTag are **shortcuts, not live lookups**. A Checks card in Vehicle details copies the number and opens the official Parivahan e-challan and PUC sites (both ask for a captcha, so the owner completes it); FASTag has no single official page because the balance is held by the issuing bank, so that row only copies the number. The owner can note what they found (FASTag balance, fines or no fines) with the date; nothing is fetched. A real lookup would need a paid provider and a small server of ours, and would send the number off the phone, so it is a separate, opt-in phase if wanted.
- Home shows only what needs action: the red "Service due" card appears only when a job is due or overdue, each row has an X to dismiss it (it comes back if it becomes overdue or a newer job replaces it), and the Service log has no permanent row on Home (it lives in Settings).

### Slice 2 (built)

- **Backup and restore** (Settings): one JSON file holding vehicles, scans, service log, documents, profile, saved chats and the photo files. It is saved through the phone's share sheet (Files, Drive, email to self) and restored by choosing the file; the app shows what is inside and asks before replacing everything. A damaged, newer or foreign file changes nothing. The AI model is not included (download it again). The file contains the name and email, so the screen says to keep it private. Adds `expo-sharing` and `expo-document-picker` (native).
- **Documents** (Settings): up to 4 photos each for RC, insurance, PUC certificate and other papers, per vehicle, stored like bill photos and deleted with the vehicle. It says a photo is a handy copy, not a replacement where the law asks for the original.
- **Tyre and battery age**: shown in the Service log from the date of the newest Tyres and Battery job ("5 years 3 months old"); flagged as ageing at 4 years for tyres and 3 for a battery, and getting old at 5 and 4. Tyres now suggest a next-due date 5 years out as well as 40,000 km, so the existing date reminder covers tyre age.
- **Battery check** (Settings): three voltage readings (engine off, idling, revved) from the adapter's voltmeter, falling back to the car's own reading. A healthy battery rests at 12.4 V or more; charging should be 13.5 to 14.8 V. The result says "weak battery" or "charging fault" in plain words. Readings are not saved. Each reading opens its own connection because starting the engine can drop the link.
- **Freeze frame and pending codes** (scan results): pending codes (Mode 07) appear as "Possible problems building up", which do not affect the score. The freeze frame (Mode 02) for the first stored code shows engine speed, temperature, speed, load and fuel trims, with a note when a trim is far from zero. These extra requests have a short timeout and any failure just leaves the section out, so they cannot make a scan fail.

### Design rules for iPhone and Android (one design, the stricter rule of both)

- Text never goes below 12 pt (the iOS minimum is 11, Material's smallest label 11); helper text is 14 or more and body and button text 16 to 17, raised in Nov 2026 after a design review found the first sizes too small to read in a car or garage. Text scales with the phone's font-size setting, and long lines may wrap rather than truncate (Settings descriptions are no longer cut off). Not yet checked at the largest accessibility size on a phone.
- Confirmations such as "Report copied" appear as a short message above the tab bar (a toast, read aloud to screen readers), not as an alert. Alerts are kept for real decisions: delete, restore, clear codes.
- Contrast of at least 4.5:1 for text in both light and dark (light palette: muted `#5d6056`, danger `#b9421a`, urgency text colours darker than their fills). The pale accent colours are for icons and fills, never text.
- Every control has a hit area of at least 48 by 48 (iOS asks 44, Material 48): small icons get extra `hitSlop`, chips are 44 tall plus slop.
- Native pickers and share sheets are used on each platform (date picker sheet on iPhone, system dialog on Android); back is the left-edge swipe on iPhone and the system back on Android.
- Motion is optional: the scan progress bar stands still when Reduce Motion (iPhone) or Remove animations (Android) is on.
- The AI assistant says it can be wrong and is not a mechanic.
- Touch feedback follows the platform: an Android ripple, and a brief dimming on iPhone (one shared `Pressable`). Backdrops that dim the whole screen keep the plain one.
- The logo and name show on Home only. Other pages show a back button; the top-level tabs (Ask AI, Settings) show no bar. Settings is grouped under My vehicle, Tools and App.

### Support pages (built)

- Settings has a Support group: **Help** (ten questions specific to the app, and a Contact support or Share a report button), **Privacy** (what stays on the phone, what leaves it only when the owner chooses, what permissions are for, and **Delete all my data**) and **About** (version and credits). Delete all my data removes records, chats, photos, reminders, the profile, the Wi-Fi address and the event log; it keeps the appearance choice and the AI model file.
- Before a store release: set `SUPPORT_EMAIL` and `PRIVACY_POLICY_URL` in `src/info/content.ts` (the Contact support button and the policy links appear once they are set), publish a privacy policy page, fill in Apple's privacy label and Google's Data safety form, and check the licence wording in About.
- Batch 2 (built): a dismissible **first-scan tip** on Home (only before the first scan; closing it keeps it closed); a one-button explanation before **Android's Bluetooth prompt**; the Android **location permission limited to Android 11 and older** (Bluetooth scanning is declared as never used for location) and the unneeded **microphone permission removed**; a **Reminders row** in Settings that shows whether notifications are on and either turns them on or opens the phone's settings; and a fuller **Clear codes** warning (it erases the saved snapshot, the light can return, emissions readiness resets).
- Batch 3 (built): **three AI models to choose from** (Qwen 2.5 0.5B at 469 MB, Gemma 3 1B at 769 MB, Qwen 2.5 1.5B at 1.0 GB). One is marked Recommended for the phone's memory, and one with too little memory is shown but cannot be picked. Only one model is kept on the phone; deleting it frees the choice again. Downloads still keep going when the owner leaves the page. A visible **demo scan** link on Home runs a sample scan with made-up codes, marked with a banner and never saved or counted. A **review prompt** uses the system's own dialog (no custom question before it) only after three real scans over at least three days, only after a scan without a serious problem, and not again for 120 days.
- Not built, by decision: feedback and retry on AI answers (the model is local and not refined). For a store release, also check `SYSTEM_ALERT_WINDOW`, which comes from the development client, in the production build.

### Full check and control unit scan (built, not yet tried on a real car)

- **Full check** (Settings, Tools): one run over the standard OBD-II interface. It lists what the car can report, the readiness self-tests (and so whether it is ready for a PUC test), stored, pending and permanent codes, the freeze frame, about 25 sensors (including fuel trims, oxygen sensors, catalyst temperature, fuel level and control module voltage), the VIN and software ID, the battery voltage at the plug, and which control units answered. It can be shared as a text report; the report includes the VIN because a garage asks for it.
- **Other control units (beta)** (Settings, Tools): reads the faults held by units that a standard scan does not reach (ABS, airbags, steering, body, dashboard). It checks the adapter's protocol, then asks each address from 700 to 7FF "are you there" and, for each unit that answers, "list your faults" (the UDS read-fault request). Read-only: it sends nothing that changes, clears or writes. It only works on 11-bit CAN cars; older cars that use a single-wire link are reported as not scanned. Units are listed by address because only the engine and transmission addresses are standard; faults show the raw code, the standard form where the car uses it, the status in plain words, and our description only when the code is in our list.
- **What a real test must show:** which addresses a 2016 Honda City answers on, whether it lists faults this way, and what format its codes are in. Honda and VW-group units may use their own fault numbers that our list does not describe; a second pass would add per-make names and descriptions. A test car needs a healthy battery, since low voltage makes units misbehave and fills their fault memory with undervoltage faults.
- The Bluetooth adapter's serial line is now chosen from the same service (not mixed across services), which fixed scans failing on the MODAXE OBDII adapter. The fix is covered by tests that use that adapter's real service order.

### Plain words with the standard name beside them

- On screen, the Full check, the freeze frame, the possible-problems panel and the other-car-computers scan show each plain-words name with the standard name beneath it in small grey type ("Exhaust cleaner (catalytic converter)" over "Catalyst"; "Fuel mixture correction (learned)" over "Long-term fuel trim"; "Possible problems" over "Pending DTCs"). Help has a "Words you may hear" glossary that explains each pair.
- Shared reports use the standard names only (DTC modes, PIDs, readiness monitors, UDS), because that is what a garage expects. They have no plain-words labels.
- Rule for new text: plain words first, standard name beside it, standard names alone in exports.

### Changes of 8 and 9 Nov 2026

- **Ask AI chat.** A fresh launch of the app opens Ask AI on a new empty chat. Switching tabs or menus inside the app returns to the chat that was open (or the same empty new chat). Earlier chats stay saved under Chats. A chat started from a scan result or a code still reopens its latest conversation.
- **Model download and delete.** The progress bar now moves (see the file-system risk above). A cancelled or failed download leaves no partial file; a server error or wrong-size file is rejected with a plain message. A model that is on the phone but will not start (out of memory, damaged) stays listed as "Downloaded, but it would not start" with Try again and Delete, and is no longer offered for download again. A delete that fails keeps the model and shows the reason.
- **Adapter safety.** One scan, battery reading, full check, car-computers scan or Clear codes at a time. Leaving a scan screen stops it. Two quick taps on different Battery check steps start only one reading. The Bluetooth-off case now says so instead of "Device not found". Scan setup is shared in one file so these rules cannot drift apart.
- **Cancelled car-computers scan** now reports how many addresses it really checked.
- **Dashboard light.** The glow plug light is a coil.
- **Larger text and toast messages**, as in the design rules above.
- **Design review** (Nov 2026) found the app Good, nothing critical; done since: a "Want everything? Run a Full check" link under the scan button on Home, a cap on how large the tab labels grow, and the code now passes the linter with no errors; still open: lime and ink are close to a common default look (consider dashboard-light colours for status and lime only for the main action), and VoiceOver and the largest text size have not been tried on a phone.

### Open questions

- Not yet checked on a real car: many cars skip freeze frames or the adapter's voltage request, and some adapters are slower than the simulator.
- Slice 1 has not been tried on a phone. Worth checking: the wording of the verdict card, the suggested next dates and distances per job type, and the Service due card on Home.
