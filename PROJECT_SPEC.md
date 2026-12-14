# MakmalMaya 3D — Project Spec for Claude Code

## What we are building

MakmalMaya 3D is a free, browser-based 3D virtual science lab for Malaysian KSSM students.
Unlike normal virtual labs that play perfect animations, it has a **Real-World Error Engine**:
if the student pours too fast or reads the burette from the wrong angle, their data actually
goes wrong. The app then diagnoses the mistake, explains it, and generates a KSSM-style lab
report in one click.

Competition: YTAC 2027, Inno-Pro category, theme "Enhancing Teaching & Learning".
Hard deadline for the demo video: **Tue 15 Dec 2026, 11:59 PM**. Build in phases so that
whatever is finished always works.

**First experiment (only one for now): Acid-base titration (Form 4 Chemistry).**
Free-fall (Form 4 Physics) and the Teacher Monitor come later (after 15 Dec).

## Tech stack (all free, no paid APIs)

- Vite + React + TypeScript
- Tailwind CSS
- three, @react-three/fiber, @react-three/drei (OrbitControls, Html, etc.)
- recharts for the live graph
- zustand for simulation state
- Simple JSON files for BM/EN text (no i18n library needed)
- PDF export: browser print with a print stylesheet (no paid service)
- Hosting later: Vercel or GitHub Pages
- No backend, no login, no student data collected

## Pages

1. **Home** – app name, one-line pitch, language toggle (BM/EN), experiment cards
   (Titration = active, Free-Fall = "Coming soon").
2. **Lab** – 3D scene on the left/top, controls + live graph + readings panel on the right/bottom.
3. **Report** – auto-generated lab report, "Print / Save as PDF" button.

Must work on a normal laptop and on a phone (responsive). Keep the 3D light so it runs on
low-end school laptops.

## The titration experiment

Default setup (make these values easy to change in one config file, and mark them
"verify against KSSM textbook"):

- Conical flask: 25.00 cm³ of 0.100 mol dm⁻³ sodium hydroxide (NaOH) + 2–3 drops phenolphthalein
  (pink in alkali)
- Burette: 0.100 mol dm⁻³ hydrochloric acid (HCl)
- True end point: 25.00 cm³ of acid (pink → colourless)
- Equation: HCl + NaOH → NaCl + H₂O; calculation uses MaVa / MbVb = a / b

### 3D scene

- Lab bench, retort stand + clamp, burette (transparent glass cylinder with scale markings
  0–50 cm³), stopcock (tap), conical flask (transparent glass), white tile under the flask.
- Liquid in the burette goes down as acid is added.
- Liquid in the flask: colour changes smoothly from pink to colourless based on pH
  (phenolphthalein: pink above pH ~8.2, colourless below).
- Drops falling from the burette tip (small spheres) when the tap is open.
- Meniscus visible at the liquid surface in the burette.
- OrbitControls with sensible limits (no going under the bench).
- A "Zoom to burette" button that moves the camera to the burette scale.

### Controls

- Tap control: Closed / Drop by drop / Slow / Fast (or a flow-rate slider).
- "Swirl flask" button (flask wobbles; track when the student last swirled).
- "Record initial reading" and "Record final reading" buttons. The reading the student gets
  depends on the camera angle (see parallax below), not always on the true value.
- "Reset / New trial" – the student should do a rough trial + at least 2 accurate trials.
- Live graph: pH (y) vs volume of acid added (x), updating in real time.

### Simulation model

- Track moles of acid added and moles of base in the flask; compute pH for a strong
  acid–strong base titration (excess OH⁻ → pH from pOH; excess H⁺ → pH directly; at
  equivalence pH 7).
- Volume added = flow rate × time while the tap is open.
- Keep all physics/chemistry in plain TypeScript functions (pure, testable), separate from
  the 3D components.

## Real-World Error Engine (the key feature)

Each error is a rule: it detects the mistake, changes the data realistically, and explains
it. Rules:

1. **Overshooting the end point (pouring too fast)**
   - Detect: flask turned colourless while flow was "Fast", or volume added goes more than
     0.50 cm³ past the true end point.
   - Effect: the final reading is too high, so the calculated concentration is wrong.
   - Fix tip: switch to drop by drop near the end point (when the pink starts fading slowly).

2. **Parallax error (wrong viewing angle)**
   - Detect: when the student records a reading, compare the camera height with the
     meniscus height. If the eye is more than about 5° above or below the meniscus, it's a
     parallax error.
   - Effect: the recorded reading is shifted (eye above → reads lower; eye below → reads
     higher). Scale the offset with the angle.
   - Fix tip: put your eye level with the bottom of the meniscus.
   - Show a small diagram of the correct eye position.

3. **Not swirling the flask**
   - Detect: more than ~2 cm³ added without swirling.
   - Effect: uneven colour, end point detected too early or late.
   - Fix tip: swirl continuously while adding acid.

4. **Not repeating / non-concordant results**
   - Detect: fewer than 2 accurate trials, or the accurate titres differ by more than
     0.10 cm³.
   - Fix tip: repeat until two titres agree within 0.10 cm³ and use their average.

5. (Optional if time allows) **Initial reading not recorded / reading not at 0.00**.

**Diagnosis panel**: after each trial, list every error found with
(a) what you did, (b) why it matters, (c) how it changed your result (too high / too low),
(d) how to fix it. Use friendly, simple language. Also show a score
like "Technique: 3/4 correct".

## One-click lab report (KSSM-style)

Generate from the student's real data (including their mistakes):

- Aim (Tujuan)
- Problem statement (Pernyataan masalah)
- Hypothesis (Hipotesis)
- Variables: manipulated, responding, fixed (Pemboleh ubah)
- Materials & apparatus (Bahan dan radas)
- Procedure (Prosedur)
- Results table: initial reading, final reading, volume used for each trial (Keputusan)
- Data analysis: average titre and concentration calculation, shown step by step
- Errors detected + how to improve (Ralat dikesan)
- Conclusion (Kesimpulan)

Mark the template "verify format with teacher". Available in BM and EN.

## Build phases (stop after each phase and show me before continuing)

- **Phase 0** – Project setup, Tailwind, routing, Home page, BM/EN toggle, folder structure.
- **Phase 1** – Static 3D lab scene with all apparatus and OrbitControls.
- **Phase 2** – Simulation: tap control, drops, liquid levels, colour change, live pH graph.
- **Phase 3** – Error Engine (rules 1–4) + diagnosis panel + reading/parallax system.
- **Phase 4** – Lab report page + print/PDF.
- **Phase 5** – Polish: loading screen, onboarding hints, mobile layout, deploy.

After 15 Dec (do not build now): Free-fall experiment, Teacher Monitor dashboard
(Supabase free tier), more error types, AR mode.

## Rules for working on this project

- Before each phase, explain the plan in simple sentences and wait for my OK.
- Keep code clean: components in `src/components`, pure logic in `src/sim`, text in
  `src/i18n/en.json` and `src/i18n/ms.json`, config in `src/config`.
- Every phase must end with the app running without errors (`npm run dev`).
- Git commits: authored as Khathera with email
  155098087+Khathera@users.noreply.github.com. Do NOT add any "Co-Authored-By: Claude"
  lines or "Generated with Claude" notes to commits, PRs or issues. Only team members' names.
