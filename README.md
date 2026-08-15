# RouterLiftNC

> **This is a work in progress** 

A motorized Z-axis retrofit for the [JessEm Mast-R-Lift II](https://jessem.com/products/mast-r-lift-ii), driven by [FluidNC](https://github.com/bdring/FluidNC) on a Fysetc E4 controller, with a web-based control panel served directly off the board.

<p align="center"><img src="docs/pictures/ui.png" width="500" alt="Web control panel UI"></p>

## Why

Why not?

## Hardware

- **Controller:** Fysetc E4, running FluidNC (v4.0.x)
- **Motor:** stepper salvaged from a 3D printer
- **Printed parts:** STL files in [`stl/`](stl/)

### Printed parts

<p align="center"><img src="docs/pictures/motor plate.png" width="400" alt="Motor mounting plate (lift plate-Body.stl)"></p>

**`lift plate-Body.stl`** — the main structural plate the stepper mounts to.

<p align="center"><img src="docs/pictures/limit mount.png" width="400" alt="Limit switch mount (lift plate-Limit Plate.stl)"></p>

**`lift plate-Limit Plate.stl`** — small bracket that holds a limit switch. Two are needed (one per limit switch) — mirror this STL for the second one.

<p align="center"><img src="docs/pictures/rail.png" width="400" alt="Z rail (lift plate-ZRail.stl), with a note about a support feature"></p>

**`lift plate-ZRail.stl`** — the rail the limit switch bracket rides on. It's designed to accept a standard T-nut. The triangular gusset at the base is a support structure added for printing — it snaps off easily once printed.

### The mechanical conversion

The router lift was disassembled to access the main lift screw (the leadscrew that raises/lowers the router). The end of that screw was drilled and tapped to accept an 8mm extension pin. Both the screw's tapped hole and the pin were cut and threaded on a lathe.

The disassembly and lathe work weren't documented in progress — this started as an experiment I didn't expect to actually work. Photos below pick up once the machined parts existed.

<p align="center"><img src="docs/pictures/IMG_6720.jpg" width="500" alt="Router lift reassembled after the lift screw was drilled and tapped"></p>

The router lift, reassembled after the lift screw was drilled and tapped to accept the extension pin.

<p align="center"><img src="docs/pictures/IMG_6724.jpg" width="500" alt="Machined 8mm extension pin and jam nut"></p>

The machined extension pin, alongside the jam nut used to lock it in place.

<p align="center"><img src="docs/pictures/IMG_6725.jpg" width="500" alt="The installed extension pin"></p>

The installed extension pin.

<p align="center"><img src="docs/pictures/IMG_6726.jpg" width="500" alt="The flexible coupling"></p>

The flexible coupling.

<p align="center"><img src="docs/pictures/IMG_6728.jpg" width="500" alt="Full coupling chain from extension pin to stepper motor"></p>

The full chain: extension pin → flexible coupling → extension rod → second coupling → stepper motor, the motor mounted on its own 3D-printed bracket (STL files in [`stl/`](stl/)).

<p align="center"><img src="docs/pictures/IMG_7037.jpg" width="500" alt="Limit switches mounted on a printed rail"></p>

The two limit switches, mounted on a printed rail/bracket.

<p align="center"><img src="docs/pictures/IMG_7047.jpg" width="500" alt="Fysetc E4 board and power supply mounted in the electronics enclosure"></p>

The electronics: a Fysetc E4 board and 24V power supply, mounted in the enclosure.

<p align="center"><img src="docs/pictures/IMG_7048.jpg" width="500" alt="Assembled stepper and coupling stack alongside the limit switch rail"></p>

Another angle of the assembled stepper/coupling stack alongside the limit switch rail.

<p align="center"><img src="docs/pictures/IMG_7049.jpg" width="500" alt="Fully assembled lift mounted inside the enclosure"></p>


[Video of it in operation](https://youtu.be/rFBqW6IBQwo).

## Setup

1. Flash [FluidNC](https://github.com/bdring/FluidNC) onto the Fysetc E4 board.
2. Upload the [`config.yaml`](config.yaml) in this repo to the board. It matches this specific build (pins, motor current, homing) — feel free to adjust it for your own hardware.
3. Build and install the web control panel (below).

The control panel itself is a single-page app which gets uploaded directly onto the board and served from there. 

### Build & install

```bash
npm install
npm run build          # produces dist/index.html.gz
npm run install-app    # builds, then uploads dist/index.html.gz to the board
```

By default `install-app` targets `lift.local`; override with `LIFT_IP=<ip> npm run install-app` if mDNS isn't resolving.

### Local development

```bash
npm run dev             # build, serve dist/ on :8080, watch for changes
```

Open `http://localhost:8080/?ip=<board-ip>` to point the dev build at a real board while iterating.

## Status

Actively evolving — see [`TODO.md`](TODO.md) for open items, notably that probing isn't confirmed working yet.
