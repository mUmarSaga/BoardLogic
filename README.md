# ⚡ BoardLogic

[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/UI-React%20%2B%20Canvas-61DAFB.svg)](https://react.dev/)
[![Course](https://img.shields.io/badge/Course-Data%20Structures%20%26%20Algorithms-emerald.svg)](#data-structures--algorithms-architecture)

**BoardLogic** is an interactive digital logic design simulator centered around **2D/3D breadboard prototyping**, **74xx-series DIP Integrated Circuits**, and **automatic Breadboard-to-Schematic netlist synthesis** — powered entirely by custom-built Data Structures & Algorithms.

Inspired by tools like *CRUMB* and *Proteus (Digital Mode)*, BoardLogic bridges the gap between hands-on physical breadboard wiring and clean logical gate schematics directly in the browser.

---

## ✨ Key Features

- **Interactive Virtual Breadboard (2D / 3D Visualization)**  
  Plug realistic **74xx-series DIP IC chips**, toggle switches, clock oscillators, resistors/jumpers, glowing LEDs, and 7-segment displays directly into breadboard tie-strips and power rails (`VCC` / `GND`).
- **Automatic Breadboard → Schematic Synthesis**  
  Converts physical jumper wires and breadboard rows into an electrical netlist and automatically lays out a clean, hierarchical left-to-right logic schematic in real time.
- **Discrete-Event Digital Signal Simulation**  
  Simulates `HIGH (1)`, `LOW (0)`, `FLOATING (Z)`, and `SHORT / CONTENTION (E)` signal states simultaneously across both the Breadboard and Schematic views with realistic nanosecond gate propagation delays.
- **Short-Circuit & Combinational Loop Detection**  
  Instantly detects and highlights illegal `VCC`-to-`GND` shorts, bus contention, and unstable combinational feedback loops before components "burn."
- **Boolean Expression → Circuit Generator**  
  Type a Boolean formula such as `Y = (A & B) | (!C ^ D)` to parse an Abstract Syntax Tree and automatically synthesize its logic gate schematic and truth table.
- **Live Logic Analyzer & Timing Waveforms**  
  Inspect multi-channel digital clock waveforms and signal transitions over a sliding time window, alongside live DSA queue/stack visualizers.
- **Time-Travel Undo / Redo & Circuit Persistence**  
  Full action history (`Ctrl+Z` / `Ctrl+Y`) and portable `.json` circuit export/import.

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

## 🔌 Supported Hardware & 74xx IC Catalog

| Category | Component / IC | Description |
| :--- | :--- | :--- |
| **Logic ICs (14-Pin DIP)** | `74HC04` | Hex Inverter (`6x NOT` gates) |
| | `74HC08` | Quad 2-Input `AND` Gate |
| | `74HC32` | Quad 2-Input `OR` Gate |
| | `74HC86` | Quad 2-Input `XOR` Gate |
| | `74HC00` | Quad 2-Input `NAND` Gate |
| | `74HC02` | Quad 2-Input `NOR` Gate |
| **Inputs & Clocking** | Toggle / DIP Switch Bank | Interactive `HIGH` / `LOW` logic inputs |
| | Push Button | Momentary logic pulse input |
| | Programmable Clock | Adjustable Hz square-wave clock generator |
| **Outputs & Displays** | Monochromatic & RGB LEDs | Real-time glowing logic state indicators |
| | 7-Segment Display (+ `7447` BCD) | Hex / BCD numeric readout |
| | Logic Probe | Pin-level `0 / 1 / Z / SHORT` state inspector |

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
│   ├── engine/               # Circuit extraction, layout & discrete-event simulator
│   │   ├── NetlistExtractor.ts
│   │   ├── SchematicLayout.ts
│   │   ├── EventSimulator.ts
│   │   └── TruthTableGen.ts
│   ├── catalog/              # 74xx DIP IC pinout definitions & gate truth models
│   ├── ui/                   # Interactive 2D/3D Breadboard, Schematic Canvas & Panels
│   └── utils/                # Undo/Redo Command Manager & JSON Save/Load
├── tests/                    # Unit tests for DSA classes & simulation accuracy
├── LICENSE
└── README.md
```

---

## 🛠️ Tech Stack

- **Core Language:** TypeScript (Strict OOP & Generics)
- **UI & Visualization:** React, HTML5 Canvas / SVG, Three.js / WebGL (3D Breadboard mode), Tailwind CSS
- **Build & Tooling:** Vite, Vitest (DSA & engine unit testing)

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
