# Web architecture

For current Effect contracts, source entry points and mission differences, see the
[architecture and maintenance guide](effect-usage.md). Checks and coverage are maintained in the
[verification guide](effect-verification.md); dated Effect integration decisions and results remain in the
[adoption history](history/effect-adoption.md).

Town Crew uses Web as its primary product implementation. Moving the existing
Vite app to the repository root removes the second build workflow from everyday
development while keeping both historical implementations available through tags.

## Boundaries

```text
main.ts — hash navigation and per-mission Effect scopes
  ├─ app/ — illustrated selection, optional progress and sound preferences
  ├─ runtime/ — primary pointer ownership, audio lifecycle, geometry primitives
  └─ missions/
       ├─ road-repair/ — existing road state machine, scene, UI and dev snapshots
       ├─ house-build/
       │    ├─ domain/house.ts — four vehicle stages, pouring, deliveries, six lifts
       │    ├─ scene.ts + vehicles.ts — house, site, crane, trucks and rendering
       │    └─ session.ts — input mapping, HUD, optional snapshots and developer entry
       ├─ fire-rescue/
       │    ├─ domain/fire.ts — water, docking, two rescue trips and ambulance transport
       │    ├─ scene.ts + vehicles.ts — shop, emergency vehicles, people, cat and water
       │    └─ session.ts + ui.ts + sounds.ts — input, hints, snapshots and water audio
       ├─ traffic-rescue/
       │    ├─ domain/traffic.ts — colours, tow assignment, first-car choice, automatic second trip, cleaning and transport
       │    ├─ domain/towing.ts — mirrored approach routes, flatbed loading and wheel-lift ground contact
       │    ├─ scene.ts + vehicles.ts — street, police, flatbed and rotating sweeper brushes
       │    └─ session.ts + ui.ts — input, hints, snapshots and audio cues
       ├─ port-cargo/
       │    ├─ domain/port.ts — two cargo directions, mirrored dock round, crane/fork trips and cargo recovery
       │    ├─ scene.ts + vehicles.ts — boat, quay, pallet boxes and forklift; shared crane/flatbed
       │    └─ session.ts + ui.ts — pointer intent, cues, independent snapshots and stage entry
       ├─ mountain-clearance/
       │    ├─ domain/mountain.ts — five-vehicle flow and versioned recovery
       │    ├─ domain/site.ts + loader.ts — shared points, rounded loader paths, scoop/pour poses
       │    ├─ scene.ts + vehicles.ts — mountain apron, bulldozer, skid loader and shared work vehicles
       │    └─ session.ts + ui.ts — pointer isolation, optional saves and stage/configuration selectors
       ├─ passenger-transfer/
       │    ├─ domain/transit.ts — passenger flow, dispatch order, doors, luggage and versioned recovery
       │    ├─ domain/terminal.ts — fixed-view berth, shared routes and passenger paths
       │    ├─ scene.ts + vehicles.ts — terminal, three passenger buses and shared-car taxi
       │    └─ session.ts + ui.ts — gestures, luggage dwell, snapshots and stage/configuration entry
       ├─ police-patrol/
       │    ├─ domain/police.ts — six checkpoint tasks, three inspections, motorcycle choice and flatbed recovery
       │    ├─ scene.ts + vehicles.ts — town blocks, motorcycles and sliding-door passenger vans
       │    └─ session.ts + ui.ts — pointer routes, configuration persistence, hints and developer entry
       ├─ rail-transfer/ — independent rail dispatch, passenger routes, four platforms and versioned recovery
       ├─ farm-harvest/ — rice rows, baler, clamp loader and two truck deliveries
       ├─ sea-fishing/ — four boats, projected gestures, catch transfers and versioned recovery
       └─ sanitation/
            ├─ domain/sanitation.ts — collection order, two bin lifts, cargo and recovery
            ├─ scene.ts + vehicles.ts — collection bay, collection vehicles and shared sweeper
            └─ session.ts + ui.ts — gestures, snapshots, handoffs and developer entry
```

Domain modules have no DOM, Three.js, storage, or Effect dependencies. Renderer
objects do not enter mission state. `runtime/` has no imports from missions:
the next mission can reuse browser resource handling without adopting road rules.
Road-specific models remain within the mission until another mission actually
needs them. The entry point shows selection and dynamically imports the selected mission.
`app/navigation.ts` owns a Fiber and scope for each menu or mission request. The latest
request waits for all previous scopes to release input, audio, renderer and WebGL context
before mounting another scene, even when an intermediate waiting request is cancelled.
Hash navigation supports browser back; HMR carries navigation/PWA cleanup promises into
the replacement module. Menu disposal also belongs to its navigation scope.
Entering from selection clears the selected mission's snapshot after the previous
scope has finished saving. Reload and HMR inside a mission restore its current
snapshot; completion badges and mute preferences survive a fresh round.

The port and fishing scenes share hull geometry and wake strokes in `runtime/boats.ts`. Sanitation and fishing share the empty basket in `runtime/basket.ts`. Each mission owns the equipment, contents, input and animation for its instances.

All twelve missions use the shared E01–E09 contracts. Scene and connection resources
register independent finalizers as they are acquired; a failure must not skip other cleanup.
Each mission composes injectable synchronous persistence and scoped audio in `services.ts` /
`startup.ts`. Startup tracing ends before the long-running frame loop and autosave worker begin;
the two workers supervise each other and stop before connection cleanup.

The mission audio Layer owns the shared AudioContext, in-flight sample requests, decoded buffers
and active effect nodes. Each session compares successive states and selects a short
[material or action sound](mission-design.md#動作與材質音效). The connection forwards page
visibility and narration status to this output. Playback is optional and never enters a snapshot.
Only the current mission's samples are decoded. The production precache includes the
[published short effects](../src/runtime/audio.ts) (Ogg Opus, 64 kbps VBR) alongside narration
(32 kbps VBR). WAV masters, including [archived recordings](mission-design.md#共用音效與母檔保存),
stay outside the build.
Both authoring commands use [the same encoder](../scripts/opus.mjs).

Narration is a connection-scoped resource in all twelve missions, acquired with `Effect.acquireRelease`.
The shared `runtime/narration.ts` owns one browser audio element. Eleven missions use
`runtime/mission-narration.ts` and `voice-controls.ts`; fire retains its specialized idle reminder.
Pure domain narration plans select instructions and committed success events. Media never enters
saved state; mute, hidden/pagehide and navigation stop playback. No narration timer or worker is added.
Published Ogg Opus clips are precached for offline play. The [voice guide](voice-narration.md) tracks authoring,
independent transcription, the offline CI hash gate, and the requirements for adding narrated missions.

Persistence accepts complete current-version snapshots, then checks domain invariants and
cancels stale input. Storage remains optional and synchronous, with caller-owned memory fallback;
pagehide and final saves do not wait for asynchronous work. Optional gesture audio and PWA
registration failures do not block gameplay; real startup, frame or autosave failures end the
mission scope and are reported after cleanup. Normal interruption remains quiet.

The [Effect lifecycle and contracts](effect-usage.md#任務生命週期) define acquisition/release order,
error boundaries, memory ownership, tracing and scheduling. The [mission differences table](effect-usage.md#各任務差異)
is the source for snapshot versions, intervals and exceptions. Verify changes through the
[shared test registrations and browser procedures](effect-verification.md), preserving the distinction
between source integration, Node coverage and actual browser results.

The Effect scope releases input/frame listeners, audio and scene resources on
HMR. The primary-pointer adapter owns capture and cancellation. The controller
maps screen movement to bucket/roller world coordinates or truck drag distance.
Gameplay advances through ordinary functions and is independent of audio success.
Each mission uses one fixed orthographic camera pose from introduction through
completion. Phase changes, work, handoffs and celebrations must not move, rotate,
zoom, switch or follow with the camera. Resolve occlusion through scene layout,
vehicle orientation and routes. Responsive frustum sizing may fit the viewport
without changing camera position or orientation; see the
[fixed-view design rule](mission-design.md#整關維持同一視角).
Both cranes test the entire stroke between pointer samples against projected
objects. A clear hit starts automatic movement during the drag and consumes the
gesture. A fresh press is required after the lift. The house accepts the material
stack, assembly base and visible part faces as well as the elevated target.
Passing the elevated pickup point lets the player keep dragging to the object.
Releasing there also works. Only the current gesture owns the offset, previous
pointer position and preview. The scene uses `runtime/crane-motion.ts` to track
cable extension and ease from the last rendered hook position into the automatic
motion. Both effects use the existing scene and action clocks. Saves retain the
horizontal position and automatic progress.

The police mission owns a pure domain state machine with two mirrored checkpoint
layouts. Its version-3 snapshot retains six continuous work fractions, round
identity (including normal-traffic order), the inspection index, selected motorcycle
and automatic inspection/crew-arrival/boarding/loading/departure time.
Motorcycles and the detective van enter from outside the frame before input unlocks.
The added automatic stages reuse version-3 elapsed time; existing stage meanings and
required fields are unchanged, so current parked/work snapshots do not replay arrival.
Pointer targets select distance along short paths; cars advance at bounded speed,
stop on release, and require endpoint dwell or valid release. The transient desired
distance and pointer ownership never survive reload. Version-1 pursuit and version-2
five-task saves are rejected. Existing renderer-only vehicle, person, cone, barrier and scenery builders
are reused; motorcycle and passenger-van geometry remains in the police mission.
The taxi, flatbed tow truck and pallet cargo now live in renderer-only runtime modules;
the original transfer/traffic/port modules re-export their unchanged factories.
Scene/session resources retain the existing Effect ownership and cancellation contracts.

## Development and release

Development shortcuts require both Vite development mode and `dev=1`.
Production ignores `stage` parameters. Normal play uses separate optional
sessionStorage snapshots per mission; completion badges and mute preferences use
localStorage. Domain-specific restoration validates stored data and releases stale
pointer gestures through `resumeRoad`, `resumeHouse` and `resumeFire`. Development snapshots
use separate versioned keys and do not award completion badges.
House snapshots use schema version 7 and include roof style, mirrored layout,
palette, family and pet. Work coordinates remain in the original site's local frame;
the scene mirrors its entire site group and converts input/projection at that boundary.
The same transform drives vehicles, buildings, crane targets and hints. Each concrete
region accepts partial pouring in any order. New rounds avoid repeating roof style,
layout and palette; a separate last-round summary survives restarting work. Development
selectors retain the round on stage resets, and explicitly select variants for testing.
Only complete version-7 snapshots resume. New play moves from the fifth installation to
empty-hook roof pickup; the roof-color development entry remains available. Empty and attached hooks
share the 144 CSS px grip, stroke geometry and attachment and release animation
durations in `runtime/crane-control.ts`. The shared crane builder exposes the
pulley centre, cable endpoint and boom tip. When a work vehicle leaves, the next one enters directly.
After the final lift, both the flatbed and crane clear the fixed view before the
session enters `complete`, records the badge and enables replay and selection.
The session saves phase, placement and attachment changes immediately.

The optional finale uses `complete.elapsed` from 0 to 15 seconds. The garage,
driveway, paving stones, flowers and mailbox use the first five seconds. The
family car, doors, residents and pets use the next ten. The session saves again
when the clock reaches 15 and the windows light up. Reload and HMR resume this
clock, including its terminal pose. Version 6 used separate handoffs and an
arrival stage, so earlier snapshots start a new round. Completion badges are
stored separately. The shared car's optional opening cabin leaves existing
traffic and police cars unchanged.

Fire snapshots keep each fire's remaining heat, the two independent rescue flags,
the current passenger and animation progress. Restoration rejects impossible
stage/action/heat/rescue combinations and releases stale pointer input. Water
and parking progress remain; loose equipment returns to a visible pickup point.
The basket moves on a plane in front of the facade. Projected character positions
and the held basket determine the nearest eligible rescue; continuous dwell is
transient pointer state. Pickup, descent and unloading each finish before the
other passenger can be selected. Separate aprons keep the parked engine clear
of the aerial truck and subsequent ambulance.

Traffic snapshots use schema version 3 and preserve both colours, the left/right
tow-type assignment, placed cones, individually removed cars, the selected car,
continuous sweeping and animation elapsed time. Interrupted equipment
returns to its pickup point; vehicle positions and cleaned patches remain. Last-round
colours are kept separately from gameplay progress so a new selection avoids repeating
the preceding pair. `runtime/emergency-models.ts` shares renderer-only ambulance,
stretcher, chassis and character builders across the fire and traffic missions.
New rounds reroll the tow assignment; development stage resets keep it. The current
format requires towTypes and firstTow; versions 1/2 start fresh. Only the first car needs a choice; the remaining truck is dispatched
automatically after the first loaded vehicle leaves.

Production browser tests exercise the built `dist/` files with real pointer
events. A separate development server tests HMR, reload, tuning and stage resets.
Both runners own their ports and use the lockfile-installed Playwright browser;
an optional `PLAYWRIGHT_CHANNEL=chrome` selects system Chrome.
CI runs desktop and touch in separate runners, with one graphical browser per
runner; the desktop job also runs the development checks. Local suites remain
sequential so graphical runs do not compete for the same GPU.

The port mission owns a version-3 snapshot and separate production/development keys.
Older versions start fresh. Current suspended cargo and partial lifting resume automatically. Empty hook movement,
attachment state, cargo position and automatic clocks persist independently of input.
The validated round includes cargo direction, layout and palette. Replay alternates
direction and independently draws either layout; restore retains the current round.
Each direction has its own stage sequence: incoming hands crane work to the forklift
and sends a loaded truck into town; outgoing unloads a truck with the forklift,
clears the work area, deploys the crane to load the ship, then sends it to the opposite
town. Outgoing truck pickup raises before insertion, lifts clear, withdraws before
lowering and turns toward the quay. Cargo sources, destinations, ownership and routes
derive from direction and the independent unloading/loading ID arrays.
Its two mirrored layouts use local work coordinates, transformed at the scene boundary
for rendering, picking, projected hints and destinations. Unloading and loading orders
are independent cargo-ID arrays; the current suspended box, fork choice/load, drive
fractions and automatic elapsed time survive reload. Desired input and vehicle
dwell are cleared. When two boxes remain, the finger's direction takes priority
over a hook passing near the other box. A clear choice starts the lift immediately.
An ambiguous choice stays highlighted until a slide selects a box or release
accepts the preview. Cancellation discards the preview. A fresh drag on the hook
or cargo to the landing preview starts the traverse and lowering sequence.
A miss retains the current position. Placement releases the box and raises the hook.
The first incoming fork pickup approaches from the pallet's outer side, with a curved turn
clear of the quay edge and a horizontal final insertion visible in both mirrored
views. After the first delivery, the forklift parks between the quay bays; its
second approach changes side to enter through the vacant first bay. This shorter
route and the parking position derive from loaded cargo IDs, so reload retains them.
Both loaded trips turn forward toward land immediately after pickup; the carried
box swings clear of the other pallet without reversing the approach. Quay pallet
orientation matches the approach, and routes remain clear of people. The side loading
position remains outside the truck: automatic loading raises first, inserts second,
then withdraws before lowering. Incoming crane departure completes before fork work;
outgoing forklift and empty-truck departure completes before crane loading.
The last work vehicle clears the dock before manual hauling. Reaching the exit lane hands off the
remaining truck or boat departure automatically; scene exit distances account for viewport
width and whole-vehicle lengths in either layout. Town arrival derives SVG animation from
the saved clock. `runtime/construction-models.ts` preserves the original house chassis,
crane and flatbed; the flatbed's optional panels default to the original house cargo.

The mountain mission owns a version-4 snapshot and two rock distributions with two
mirrored layouts. New rounds alternate distribution, independently choose layout, and draw a shuttle color from the transfer bus palettes, excluding the previous color;
soil and rock loading orders are independent child choices. Both soil strips and their bulldozer routes are
horizontal within the fixed camera view, exposing the blade and moving soil from the side. A first
push retreats behind both strips before changing lanes and accepting another
gesture. The widened foreground road and guardrail leave whole-vehicle clearance.
The excavator loads the three original boulders before the skid loader takes the two soil piles. Its
direct cleared-ground routes, pickup/back-out, rear-bed park/manual lift/advance/pour and clear-before-
lowering poses live in pure `domain/loader.ts`; `domain/site.ts` owns the shared
push/soil/bed coordinates. The renderer and real-model clearance tests use these
same helpers. Ground soil, full bucket and bed soil derive from the saved transfer
clock, so interruptions cannot duplicate material. Loader approach, selected pile,
full bucket, parked state, partial lift, ordered soil IDs and automatic clocks persist.
`loaderDocked` separates driving from raising; `loaderTravel` measures the active leg
or lift fraction. Parking consumes the pointer and accepts only a fresh upward drag.
Only complete version-4 mountain saves resume, including their work order and shuttle palette. Versions 1–3
start fresh. New rounds use rock-first order. `stageOrder` supplies the renderer and snapshot validator
with the appropriate sequence, including vehicle handoffs and progress icons.
After the first pour the loader waits beside the remaining pile; after the last pour
it exits from the dock. Fine residue is traversable, and removed piles no longer
affect clearance. The shared truck remains unchanged: two original boulders support a third in the
original-length bed, then soil fills their gaps without raising the stones.
Pickup raises the rock and parks the high
bucket clear of rock/bed targets so phone projections retain a usable drag distance.
Automatic pickup/unloading releases pointer
ownership. Bucket/load positions, ordered rock IDs, soil fractions, hauling, cleaning
and animation clocks persist; uncommitted dwell and pointer targets are cleared.
In new rounds the truck arrives before the excavator, the excavator leaves before
the loader arrives, and the loader leaves before manual hauling. The truck departs
before the sweeper. The 16-second reopening clock moves
barriers before the car and shuttle pass. Replay becomes available at eight seconds. Reload restores the clock and shuttle color. Development saves are
separate and configuration selectors retain the current stage.
`runtime/excavator-model.ts` preserves the original road renderer while pure fixed-arm
math lives in `runtime/excavator-arm.ts`; `runtime/sweeper.ts` preserves the original
traffic sweeper; `runtime/road-barrier.ts` preserves the original road barrier.
Original mission exports and behavior remain. Shared SVG vehicle
icons live in `app/road-vehicle-art.ts` and `app/traffic-vehicle-art.ts`.

The transfer mission has a version-4 snapshot and two terminal configurations. A public
bus delivers six passengers, then the taxi and a randomly selected school bus or coach
arrive together. The child dispatches either one first; the remaining large vehicle
arrives after both leave. The coach always stows one suitcase before boarding travellers. A single
large-vehicle berth and separate taxi loading bay use whole-vehicle departure handoffs.
The 5-metre road is one-way from left to right, with direction arrows and no centre
divider. Both loading bays sit outside the through lane on the near side, next to
one continuous platform; separate school/coach holding spaces lie on the far side.
`domain/terminal.ts` shares platform and asphalt outlines, the small planted divider,
all four vehicle routes, door positions and waiting points with rendering and tests.
Forward-only lane changes carry explicit eased headings and preserve the swept
body's curb clearance. The school bus merges onto the road before approaching the
large-vehicle bay; the coach pulls forward diagonally from its own holding space.
All four depart into `ROAD.outbound`, eliminating the previous turning loop.
Clearance checks cover the full model, mirrors, the other waiting vehicle, paved
surfaces, platform and divider; simultaneous entrance clocks also avoid overlap.
`passenger-transfer/view.ts` supplies the same camera and resize rules to rendering
and whole-route visibility tests.
Approach geometry,
door locations, actual passenger routes, luggage targets and hints derive from the
same round. The last 30 cm of driving align automatically after a deliberate drag.
Door work and driving fractions persist independently of input; restore discards
stale pointer ownership and uncommitted suitcase dwell. Automatic unloading,
boarding, luggage insertion, vehicle entrance and departure retain their clocks.
Both transfer vehicles drive in from offscreen before choice becomes available;
the remaining large vehicle drives in automatically after the pair fully leaves,
then hands control to the child at its approach point. All entrance clocks survive reload.
Versions 1/2/3 and saves without an explicit companion start fresh.
Final-visit stage IDs retain their original `coach-` prefix for saved progress and development
links; vehicle identity, labels, passengers and doors derive from the saved companion.
An early coach visit retains its selected vehicle through luggage loading and then returns
to the pair's boarding/departure flow. The suitcase uses a coach-local pose transformed by
the full vehicle position and heading; clearance tests keep its geometry inside the compartment.
Neutral choice shows both vehicle rings and nearby picture labels, without defaulting
the route hint to one vehicle. Opening a door or
finishing a drive consumes the gesture before the next task becomes available.
The taxi extends the original opening-door car with optional side/rear-only door
selection; existing callers keep all-door behaviour. `runtime/resident.ts` extracts
the original house person without changing its default geometry or colours.
Three new passenger buses have open interiors and real boarding gaps; the coach's
lower luggage compartment receives the suitcase lying flat. No renderer state
enters the domain or snapshot.

## Sanitation mission

`src/missions/sanitation/` owns pure collection/drive/lift rules, the validated
version-2 round, random recycling pair and middle-truck order, independent loading orders and automatic handoff clocks.
`domain/site.ts` supplies the same parked, prop, intake, cargo and bin-lift poses to
rendering, hit targets and tests. The rear garbage lift and side food-bin lift need
fresh upward gestures after locking. Lift height follows the pointer directly;
driving has bounded speed, while cleaning keeps a monotonic swept fraction.
The fixed rear three-quarter camera exposes both loading directions in both layouts.
The centred through road, separate collection bay, diagonal approaches/merges and full
vehicle headings share site coordinates. Loaded parcels use truck-local transforms;
the food side lift folds for travel. Stage and progress order follow the saved round.
The scene reuses the original sweeper and six-wheel construction flatbed, plus
shared people/scenery/chassis. New collection bodies have actual hopper/roof openings.
The mission follows E01–E09: scoped scene/audio/session ownership, frame/auto-save
supervision, optional synchronous storage, Schema recovery, injected services and
startup spans. Lazy entry, menu, badges and PWA precaching include the ninth mission.

## Further missions

Before designing a new mission or maintaining an existing one, follow [AGENTS.md](../AGENTS.md),
the [mission design principles and proposal checklist](mission-design.md), and the
[Effect maintenance/new-mission checklist](effect-usage.md#維護與新增關卡清單).
Select checks from the [verification guide](effect-verification.md#按變更選擇驗證);
new missions must also register their adapters, fixtures and test-runner/browser entries.
Each proposal defines its fixed task dependencies, round variations, child-controlled choices,
nonrepetition policy and restore behaviour. Keep validated round configuration in domain state;
rendering, interaction targets, hints and routes derive from that same configuration. Select it
once for a fresh round and persist it with progress, rather than rerolling on reload or render.
Keep the previous-round summary separately so restarting work can still avoid repeating it.
Provide explicit configurations for development and deterministic tests; validate all main layouts
and allowed task orders before adding more combinations. No generic randomisation framework is required.

Use the [model catalog](model-catalog.md) before creating vehicles, characters, props
or scenery. It includes models embedded in scene setup, not just exported builders.
Search all mission sources and inspect the original appearance before implementing a
similar object. When reuse appears, extract the existing renderer code and preserve its
geometry, materials and scale; mission rules remain independent. Keep the catalog in
sync with additions, moves, changes and deliberate variants.

Add a sibling mission with its own domain, controller, scene and cues. Decide its
interaction first: firefighting's continuous aiming and two passenger trips do
not follow the excavator/truck/roller state machine. Selection and optional
progress storage are shared by all missions. Further abstractions
should follow actual reuse. A generic mission engine is not required.

## History

- `bevy-prototype`: preserves the latest Rust code and original project notes.
- `web-prototype`: preserves the complete browser experiment under `web/`.
- `main`: the root Web project, verified and promoted after migration checks.

The local checkout directory may retain its old name so existing Codex tasks
and browser previews keep working. The GitHub repository name and npm package
name are independent of that directory.
