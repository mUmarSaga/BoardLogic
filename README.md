# ⚡ BoardLogic

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/UI-React%20%2B%20Canvas-61DAFB.svg)](https://react.dev/)
[![Course](https://img.shields.io/badge/Course-Data%20Structures%20%26%20Algorithms-emerald.svg)](#data-structures--algorithms-architecture)

**BoardLogic** is an interactive 2D digital logic design simulator centered around **multi-breadboard prototyping**, **Ben Eater SAP-1 compatible 74LS-series DIP ICs**, and **automatic Breadboard-to-Schematic netlist synthesis** — powered entirely by custom-built Data Structures & Algorithms.

Inspired by tools like *CRUMB*, *Proteus (Digital Mode)*, and **Ben Eater's 8-Bit Breadboard Computer (SAP-1)**, BoardLogic bridges the gap between hands-on multi-breadboard wiring and clean logical gate schematics directly in the browser.

---

## ✨ Key Features

- **Infinite Multi-Breadboard 2D Canvas**  
  Spawn, snap, arrange, and **duplicate entire wired breadboards** on a smooth pan-and-zoom canvas — making modular multi-board builds (like Registers, ALU, Clock, and 8-bit W-Bus stacks) fast and intuitive.
- **Modular Single-File IC Architecture (`1 IC = 1 File`)**  
  Every DIP chip lives in its own standalone file (`src/ics/<chip>.ts`) declaring its pinout, pin directions (`INPUT | OUTPUT | BIDIRECTIONAL | VCC | GND`), optional internal latch/memory state, and pure logic evaluation function.
- **Automatic Breadboard → Schematic Synthesis**  
  Converts physical jumper wires and breadboard rows into an electrical netlist and automatically lays out a clean, hierarchical left-to-right logic schematic in real time.
- **Discrete-Event Tri-State Digital Simulation**  
  Simulates `HIGH (1)`, `LOW (0)`, `WEAK PULL-UP/DOWN`, `HIGH-Z / TRI-STATE (Z)`, and `SHORT / CONTENTION (E)` states simultaneously across Breadboard and Schematic views with nanosecond gate propagation delays.
- **Discrete Passives Without Analog SPICE Bloat**  
  - **Fixed Resistors:** Provide weak pull-up/pull-down logic levels and graph-verified series current protection for LEDs (`⚠️ Overcurrent` detection if omitted).
  - **Variable Resistor (Potentiometer):** Interactive `0%–100%` knob that dynamically scales the `NE555` timer's event-queue frequency (`Hz`).
- **Short-Circuit & Combinational Loop Detection**  
  Instantly detects and highlights illegal `VCC`-to-`GND` shorts, shared-bus contention, and unstable combinational feedback loops.
- **Boolean Expression → Circuit Generator, Waveforms & Undo/Redo**  
  Synthesize gates from Boolean formulas (`Y = (A & B) | !C`), view sliding-window clock waveforms, and step through full `Ctrl+Z` / `Ctrl+Y` command history + `.json` save/load.

---

## 🧠 System Pipeline

```mermaid
flowchart LR
    A["Breadboard Holes & Jumper Wires"] -->|"Union-Find O(α(N))"| B["Unified Electrical Nets"]
    B -->|"Graph + BFS Queue O(V + E)"| C["Logical Netlist & Short Detection"]
    C -->|"Kahn's Topological Queue O(V + E)"| D["Auto-Generated Logic Schematic"]
    C -->|"Binary Min-Heap O(log E)"| E["Discrete-Event Signal Simulator"]
    F["Boolean Formula Input"] -->|"Shunting-Yard Stack + AST"| D
    E -->|"Circular Ring Buffer O(1)"| G["Live Waveform & LED / 7-Seg Output"]
```

---

## 📊 Data Structures & Algorithms Architecture

Every core subsystem in **BoardLogic** is driven by custom generic OOP data structures implemented from scratch inside `src/dsa/`:

| Data Structure / Algorithm | Engineering Role in BoardLogic | Time Complexity | Space Complexity |
| :--- | :--- | :---: | :---: |
| **Disjoint Set (Union-Find)** *(Path Compression + Rank)* | Merges connected breadboard 5-hole tie-strips, `VCC`/`GND` rails, and chained jumper wires into unified electrical nets | `O(α(N))` | `O(N)` |
| **Directed Graph (Adjacency List) + BFS Queue** | Extracts pin-to-pin logical netlist graphs from physical IC placements and detects `VCC`-to-`GND` short circuits | `O(V + E)` | `O(V + E)` |
| **Topological Sort (Kahn’s Algorithm via Queue)** | Assigns hierarchical left-to-right gate ranks (`Inputs → Gates → Outputs`) for auto-schematic layout and detects feedback cycles | `O(V + E)` | `O(V)` |
| **Priority Queue (Binary Min-Heap)** | Schedules and processes discrete signal-transition events ordered chronologically by gate propagation delay timestamps | `O(log E)` | `O(E)` |
| **Stack (Shunting-Yard) + Binary Expression Tree (AST)** | Parses infix Boolean algebra equations with operator precedence and synthesizes corresponding gate networks | `O(L)` | `O(L)` |
| **Dual Stacks (`UndoStack` & `RedoStack`)** | Implements Command-pattern state snapshots for placing ICs, routing wires, and deleting components | `O(1)` | `O(H)` |
| **Circular Queue (Ring Buffer)** | Stores fixed-window clock-tick signal samples for the live Digital Logic Analyzer / Timing Diagram | `O(1)` | `O(W)` |
| **Hash Map / Dictionary** | Provides instant lookup for 74xx IC pinout metadata, net voltages, and canvas node coordinates | `O(1)` avg | `O(N)` |

---

## 🔌 Supported Hardware & Ben Eater SAP-1 IC Catalog

BoardLogic's component kit is scoped specifically around building modular digital circuits up to a complete **Ben Eater SAP-1 8-Bit Breadboard CPU**:

| Category | Component / IC | Description |
| :--- | :--- | :--- |
| **Basic Logic Gates** | `74LS04` | Hex Inverter (`6× NOT`) |
| | `74LS08` | Quad 2-Input `AND` Gate |
| | `74LS32` | Quad 2-Input `OR` Gate |
| | `74LS86` | Quad 2-Input `XOR` Gate (ALU Add/Subtract control) |
| | `74LS00` | Quad 2-Input `NAND` Gate |
| **SAP-1 CPU Building Blocks** | `NE555` | Digital Astable/Monostable Timer IC (paired with Variable Resistor) |
| | `74LS173` | 4-Bit D-Type Register with Tri-State Outputs (`Reg A`, `Reg B`, `IR`, `MAR`) |
| | `74LS245` | Octal Bus Transceiver with Tri-State `HIGH-Z` Outputs (`8-Bit W-Bus`) |
| | `74LS283` | 4-Bit Binary Full Adder with Fast Carry (`8-Bit ALU`) |
| | `74LS161` | 4-Bit Synchronous Binary Counter (`Program Counter`) |
| | `74LS157` | Quad 2-to-1 Data Selector / Multiplexer (`Run/Prog` mode select) |
| | `74LS189` | 64-Bit (`16×4`) Random Access Memory with Inverted Outputs (`SAP-1 RAM`) |
| | `AT28C16` | `2K×8` Programmable EEPROM (loadable hex/JSON for Microcode & 7-Seg Decoder) |
| **Passives & Inputs** | Fixed Resistors (`220Ω`, `1kΩ`, `10kΩ`) | Weak pull-up / pull-down nets & LED series current-limiting check |
| | Variable Resistor (Potentiometer) | Interactive `0–100%` wiper controlling `NE555` clock tick rate |
| | DIP Switches & Push Buttons | Static bit programming & manual single-step clock pulses |
| **Outputs & Displays** | LEDs (Red, Green, Yellow, Blue) | Pin/Bus logic indicators with series-resistor overcurrent warning |
| | 7-Segment Display | Multiplexed / BCD numeric output display |

---

## 🧩 Single-File IC Plugin Design (`src/ics/`)

Adding any new digital IC requires **zero changes to the simulator or canvas engine** — just drop one self-contained TypeScript file into `src/ics/`:

- **Pin Metadata:** Pin number, datasheet label (`1A`, `OE̅`, `CLK`, `VCC`, `GND`), and role (`INPUT | OUTPUT | BIDIRECTIONAL | VCC | GND`).
- **Power Enforcement:** Outputs automatically float (`Z`) if `VCC` and `GND` pins are not powered.
- **Optional Internal State:** Stateless gates remain pure functions; sequential chips (`74LS173`, `74LS161`, `74189`, `AT28C16`) encapsulate their own latch/RAM data and clock-edge detection.
- **Evaluation Contract:** `evaluate(pinInputs, internalState, ctx) => { outputs, nextState?, nextWakeupNs? }` returning `0 | 1 | 'W0' | 'W1' | 'Z' | 'X'`.

### 📋 Ben Eater SAP-1 IC Implementation Checklist (Assigned to Bilal Raza)

Copy [`src/ics/74LS04.ts`](./src/ics/74LS04.ts) as the template, register each new chip in [`src/ics/index.ts`](./src/ics/index.ts), add a unit test modeled on [`tests/74LS04.test.ts`](./tests/74LS04.test.ts), and verify with `npm test`:

**Basic Logic Gates**
- [x] `74LS04` — Hex Inverter (`DIP-14`, sample template)
- [x] `74LS08` — Quad 2-Input AND Gate (`DIP-14`, reference)
- [x] `74LS00` — Quad 2-Input NAND Gate (`DIP-14`)
- [x] `74LS02` — Quad 2-Input NOR Gate (`DIP-14`)
- [x] `74LS32` — Quad 2-Input OR Gate (`DIP-14`)
- [x] `74LS86` — Quad 2-Input XOR Gate (`DIP-14`)

**Decoders & Multiplexers**
- [x] `74LS138` — 3-to-8 Line Decoder (`DIP-16`)
- [x] `74LS139` — Dual 2-to-4 Line Decoder (`DIP-16`)
- [x] `74LS157` — Quad 2-to-1 Line Data Selector / Multiplexer (`DIP-16`)

**Flip-Flops, Registers, Counters & ALU**
- [x] `74LS107` — Dual JK Flip-Flop (`DIP-14`) *(Note: replaces `74LS76` from the videos; verify `74LS107` datasheet pinout)*
- [x] `74LS161` — 4-Bit Synchronous Binary Counter (`DIP-16`)
- [x] `74LS173` — 4-Bit D-Type Register with Tri-State Outputs (`DIP-16`)
- [x] `74LS245` — Octal Bus Transceiver (`DIP-20`, uses `BIDIRECTIONAL` pins)
- [x] `74LS273` — Octal D Flip-Flop (`DIP-20`)
- [x] `74LS283` — 4-Bit Binary Full Adder (`DIP-16`)

**Memory & Timer**
- [x] `74189` — 64-Bit (`16×4`) Random Access Memory (`DIP-16`)
- [x] `28C16` (`AT28C16`) — `2K×8` Programmable EEPROM (`DIP-24`, `rowSpan: 6`)
- [x] `555` (`NE555`) — Astable / Monostable Timer IC (`DIP-8`, real RC timing)

### 📋 Phase 2: Extended IC Catalog (Assigned to Bilal Raza)

> For wide `0.6"` packages (`DIP-24` / `DIP-28`), set `rowSpan: 6` on the `ICDef` (see [`src/ics/AT28C16.ts`](./src/ics/AT28C16.ts)). Every new IC must be registered in [`src/ics/index.ts`](./src/ics/index.ts) with a matching unit test passing `npm test`.

**EEPROMs & Static RAMs (Wide `rowSpan: 6`)**
- [ ] `AT28C64` — `8K×8` Parallel EEPROM (`DIP-28`, `rowSpan: 6`)
- [ ] `AT28C128` — `16K×8` Parallel EEPROM (`DIP-28`, `rowSpan: 6`)
- [ ] `AT28C256` — `32K×8` Parallel EEPROM (`DIP-28`, `rowSpan: 6`)
- [ ] `AT28C512` — `64K×8` Parallel EEPROM (`DIP-28`, `rowSpan: 6`)
- [ ] `6264` (`HM6264`) — `8K×8` Static RAM (`DIP-28`, `rowSpan: 6`)
- [ ] `62256` (`HM62256`) — `32K×8` Static RAM (`DIP-28`, `rowSpan: 6`)

**Extended 74LS Logic Gates**
- [ ] `74LS01` — Quad 2-Input NAND Gate, Open-Collector (`DIP-14`)
- [ ] `74LS03` — Quad 2-Input NAND Gate, Open-Collector (`DIP-14`)
- [ ] `74LS10` — Triple 3-Input NAND Gate (`DIP-14`)
- [ ] `74LS11` — Triple 3-Input AND Gate (`DIP-14`)
- [ ] `74LS14` — Hex Schmitt-Trigger Inverter (`DIP-14`)
- [ ] `74LS20` — Dual 4-Input NAND Gate (`DIP-14`)
- [ ] `74LS21` — Dual 4-Input AND Gate (`DIP-14`)
- [ ] `74LS27` — Triple 3-Input NOR Gate (`DIP-14`)
- [ ] `74LS30` — Single 8-Input NAND Gate (`DIP-14`)
- [ ] `74LS266` — Quad 2-Input XNOR Gate (`DIP-14`)

**Flip-Flops, Latches & Registers**
- [ ] `74LS73` — Dual JK Flip-Flop with Clear (`DIP-14`)
- [ ] `74LS74` — Dual D-Type Positive-Edge Flip-Flop with Preset & Clear (`DIP-14`)
- [ ] `74LS75` — 4-Bit Bistable D Latch (`DIP-16`)
- [ ] `74LS76` — Dual JK Flip-Flop with Preset & Clear (`DIP-16`)
- [ ] `74LS112` — Dual JK Negative-Edge Flip-Flop with Preset & Clear (`DIP-16`)
- [ ] `74LS174` — Hex D-Type Flip-Flop with Clear (`DIP-16`)
- [ ] `74LS175` — Quad D-Type Flip-Flop with Complementary Outputs (`DIP-16`)
- [ ] `74LS279` — Quad S̅-R̅ Latch (`DIP-16`)
- [ ] `74LS373` — Octal Transparent D-Type Latch with Tri-State Outputs (`DIP-20`)
- [ ] `74LS374` — Octal D-Type Edge-Triggered Flip-Flop with Tri-State Outputs (`DIP-20`)
- [ ] `74LS377` — Octal D-Type Flip-Flop with Clock Enable (`DIP-20`)

**Shift Registers & Counters**
- [ ] `74LS90` — Decade (BCD) Ripple Counter (`DIP-14`)
- [ ] `74LS92` — Divide-by-12 Ripple Counter (`DIP-14`)
- [ ] `74LS93` — 4-Bit Binary Ripple Counter (`DIP-14`)
- [ ] `74LS160` — Synchronous Decade Counter with Async Clear (`DIP-16`)
- [ ] `74LS162` — Synchronous Decade Counter with Sync Clear (`DIP-16`)
- [ ] `74LS163` — 4-Bit Synchronous Binary Counter with Sync Clear (`DIP-16`)
- [ ] `74LS164` — 8-Bit Serial-In / Parallel-Out Shift Register (`DIP-14`)
- [ ] `74LS165` — 8-Bit Parallel-In / Serial-Out Shift Register (`DIP-16`)
- [ ] `74LS166` — 8-Bit Parallel-Load Shift Register (`DIP-16`)
- [ ] `74LS190` — Synchronous Up/Down BCD Decade Counter (`DIP-16`)
- [ ] `74LS191` — Synchronous Up/Down 4-Bit Binary Counter (`DIP-16`)
- [ ] `74LS192` — Synchronous Up/Down Dual-Clock BCD Counter (`DIP-16`)
- [ ] `74LS193` — Synchronous Up/Down Dual-Clock 4-Bit Binary Counter (`DIP-16`)
- [ ] `74LS194` — 4-Bit Bidirectional Universal Shift Register (`DIP-16`)
- [ ] `74LS393` — Dual 4-Bit Binary Ripple Counter (`DIP-14`)
- [ ] `74LS595` — 8-Bit Shift Register with Output Latches & Tri-State (`DIP-16`)

**Decoders, Encoders & Multiplexers**
- [ ] `74LS42` — 4-to-10 BCD-to-Decimal Decoder (`DIP-16`)
- [ ] `74LS47` — BCD-to-7-Segment Decoder/Driver, Active-LOW for Common-Anode (`DIP-16`)
- [ ] `74LS48` — BCD-to-7-Segment Decoder/Driver, Active-HIGH for Common-Cathode (`DIP-16`)
- [ ] `74LS147` — 10-to-4 Priority Encoder (`DIP-16`)
- [ ] `74LS148` — 8-to-3 Priority Encoder (`DIP-16`)
- [ ] `74LS151` — 8-to-1 Data Selector / Multiplexer (`DIP-16`)
- [ ] `74LS153` — Dual 4-to-1 Data Selector / Multiplexer (`DIP-16`)
- [ ] `74LS154` — 4-to-16 Line Decoder / Demultiplexer (`DIP-24`, `rowSpan: 6`)
- [ ] `74LS158` — Quad 2-to-1 Inverted Data Selector / Multiplexer (`DIP-16`)
- [ ] `74LS251` — 8-to-1 Multiplexer with Tri-State Outputs (`DIP-16`)
- [ ] `74LS257` — Quad 2-to-1 Multiplexer with Tri-State Outputs (`DIP-16`)

**Buffers, Bus Drivers, Comparators & ALU**
- [ ] `74LS125` — Quad Bus Buffer Gate with Active-LOW Tri-State (`DIP-14`)
- [ ] `74LS126` — Quad Bus Buffer Gate with Active-HIGH Tri-State (`DIP-14`)
- [ ] `74LS240` — Octal Inverting Buffer / Line Driver with Tri-State (`DIP-20`)
- [ ] `74LS241` — Octal Non-Inverting Buffer / Line Driver with Tri-State (`DIP-20`)
- [ ] `74LS244` — Octal Buffer / Line Driver with Tri-State (`DIP-20`)
- [ ] `74LS83` — 4-Bit Binary Full Adder with Fast Carry (`DIP-16`)
- [ ] `74LS85` — 4-Bit Magnitude Comparator (`DIP-16`)
- [ ] `74LS181` — 4-Bit Arithmetic Logic Unit (`DIP-24`, `rowSpan: 6`)
- [ ] `74LS688` — 8-Bit Magnitude / Identity Comparator (`DIP-20`)

---

## 🗺️ Development Roadmap

1. **Phase 1 — Infinite Multi-Breadboard 2D Canvas:** Smooth pan/zoom workspace where multiple breadboards can be spawned, snapped vertically/horizontally, moved, and duplicated.
2. **Phase 2 — Custom `src/dsa/` Core & Breadboard Wiring + Single-File ICs:** Generic OOP DSA classes + unit tests, jumper wire routing, passive components, DIP IC placement, Union-Find netlist extraction, and Min-Heap discrete-event simulation.
3. **Phase 3 — Auto-Schematic Synthesis:** Kahn's Topological Sort layout engine converting breadboard netlists into an interactive layered schematic view.
4. **Phase 4 — DSA Inspector, Waveforms & SAP-1 Presets:** Live visualizers for Union-Find nets / Min-Heap events / Undo-Redo stacks, Ring-Buffer logic analyzer waveforms, Boolean formula parser, and loadable SAP-1 module presets.

---

## 🗂️ Planned Project Structure

```text
BoardLogic/
├── src/
│   ├── dsa/                  # Custom generic OOP Data Structures (from scratch)
│   │   ├── Stack.ts          # Generic LIFO Stack<T>
│   │   ├── Queue.ts          # Generic FIFO Queue<T>
│   │   ├── MinHeap.ts        # Binary Min-Heap PriorityQueue<T>
│   │   ├── DisjointSet.ts    # Union-Find with path compression & union by rank
│   │   ├── Graph.ts          # Directed Adjacency-List Graph + BFS & Kahn's Sort
│   │   ├── ExpressionTree.ts # Shunting-Yard parser & Boolean AST
│   │   └── CircularBuffer.ts # Fixed-capacity Ring Buffer for waveform history
│   ├── ics/                  # Single-file IC definitions (1 file = 1 complete IC)
│   │   ├── types.ts          # ICDefinition interface & pin state types
│   │   ├── 74LS04.ts         # Hex NOT
│   │   ├── 74LS08.ts         # Quad AND
│   │   ├── 74LS173.ts        # 4-Bit D-Register (Tri-state)
│   │   ├── 74LS245.ts        # 8-Bit Bus Transceiver
│   │   ├── 74LS283.ts        # 4-Bit Full Adder
│   │   └── ...               # NE555, 74LS161, 74LS189, AT28C16, etc.
│   ├── engine/               # Circuit extraction, layout & discrete-event simulator
│   │   ├── NetlistExtractor.ts
│   │   ├── SchematicLayout.ts
│   │   ├── EventSimulator.ts
│   │   └── TruthTableGen.ts
│   ├── ui/                   # Multi-Breadboard 2D Canvas, Schematic View & DSA Panels
│   └── utils/                # Dual-Stack Undo/Redo Manager & JSON Save/Load
├── tests/                    # Unit tests for DSA classes & IC truth/timing accuracy
├── LICENSE
└── README.md
```

---

## 🛠️ Tech Stack

- **Core Language:** TypeScript (Strict OOP & Generics)
- **UI & 2D Visualization:** React, HTML5 Canvas / SVG, Tailwind CSS
- **Build & Tooling:** Vite, Vitest (DSA & IC unit testing), Node.js (`v26`)

---

## 🚀 Getting Started

> *Project scaffolding is actively under development.* Once initialized:

```bash
# Clone the repository
git clone https://github.com/mUmarSaga/BoardLogic.git
cd BoardLogic

# Install dependencies
npm install

# Start the development server
npm run dev
```

---

## 👥 Team

Developed as a Semester Project for **Data Structures & Algorithms (DSA)** at the **University of Engineering and Technology (UET), Lahore — Department of Computer Science**:

- **Muhammad Umar** (`2025-CS-27`) — *Team Lead: Core Graph & Simulation Engine, Netlist Extraction, Auto-Schematic Layout & Breadboard Visualization*
- **Bilal Raza** (`2025-CS-10`) — *Generic DSA Module, Boolean Expression Parser, Truth Table Generator, IC Catalog & Circuit Persistence*

---

## 📄 License

Distributed under the **MIT License**. See [`LICENSE`](./LICENSE) for full details.
