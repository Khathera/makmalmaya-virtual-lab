# MakmalMaya

**A free 3D virtual science lab where mistakes are real — KSSM practicals for every Malaysian student.**

*Makmal maya* means "virtual lab" in Bahasa Melayu.

> Every mistake teaches a lesson.

---

## The problem

- Many Malaysian schools, especially rural ones, don't have enough lab equipment or chemicals, so students skip compulsory practicals (*Amali Wajib*) or only watch the teacher do them.
- Teachers can't watch 30 students at once to catch who is reading the burette wrongly, and checking lab reports takes a lot of time.
- Most virtual labs play perfect animations, so students never learn what goes **wrong** in a real lab.

## Our goal

To make sure every Malaysian student can learn science practicals properly — even without a real lab — by practising, making real mistakes and learning from them, while giving teachers clear insight into how their students are doing.

## How it works

1. **Do the practical** — handle realistic 3D apparatus in the browser: open the burette tap, swirl the flask, read the scale.
2. **Make real mistakes** — our **Real-World Error Engine** lets mistakes such as overshooting the end point or parallax error actually change your data.
3. **Learn from them** — the lab diagnoses what went wrong, explains why it matters and how to fix it, then builds a KSSM-style lab report from your real results.

## Features

| Feature | Status |
|---|---|
| Home page, BM / English, accessibility controls (pause animations, larger text) | ✅ Done |
| Acid–base titration (Form 4 Chemistry) in 3D: burette with real scale and meniscus, flask, stand, tile | ✅ Done |
| Prepare the flask (pipette NaOH, add phenolphthalein), tap control, drops, swirling, rising flask level | ✅ Done |
| Live pH graph (titration curve) | ✅ Done |
| Real-World Error Engine with instant red-pen alerts | ✅ Done |
| Reading the burette from the camera "eye" — parallax error, too-far check | ✅ Done |
| Diagnosis panel: technique score, every mistake explained, effect on the result | ✅ Done |
| Concordant results check (KSSM 0.10 cm³ rule) and average titre | ✅ Done |
| One-click KSSM-style lab report (BM / English, printable) | ✅ Done |
| Guide bar: what to do next | ✅ Done |
| Lab list page grouped by subject (Kimia / Fizik / Biologi) | ✅ Done |
| Alkali metals + water (Form 4 Chemistry), fully hands-on: click and hold the real 3D objects | ✅ Done |
| Alkali reactions: Li fizzes, Na melts and darts, K burns lilac; size and temperature change how violent it is; big pieces explode | ✅ Done |
| Safety Error Engine: no goggles (red flash), bare hands, piece too big, hot water, oil not dried, unfair test | ✅ Done |
| Red litmus test, results table, reactivity ranking, safety score and KSSM-style report | ✅ Done |
| Titration uses a different unknown NaOH sample every session (0.080–0.120 mol dm⁻³), so every student has their own answer | ✅ Done |
| Hidden "Show answer" in the Guide (unlocks after an accurate trial; the report shows if it was opened) | ✅ Done |
| Personal reports: "My performance" box, discussion and conclusion written from the student's own trials | ✅ Done |
| Mystery Salt (Form 4 Chemistry): identify the cation of an unknown salt with NaOH, NH₃ and KI, hands-on with droppers and test tubes | ✅ Done |
| Every Mystery Salt session is a real-world "case" (8 possible ions), with a detective notebook, a suspects board that crosses out ions from the student's own notes, and a "CASE SOLVED" stamp | ✅ Done |
| Electrolysis & copper plating (Form 5 Chemistry): pour a solution, place electrodes in the + and − holders, switch on, collect gases in test tubes and test them with splints and litmus | ✅ Done |
| 4 missions covering the KSSM factors (electrochemical series, concentration, type of electrode) plus copper-plating a key; half-equations in a personal report | ✅ Done |
| Rate of reaction, free fall, radioactivity, microorganisms | 🗓️ Planned |
| Teacher Monitor dashboard | 🗓️ Planned |

## How to use (titration lab)

1. **Prepare the flask** — pipette 25.00 cm³ NaOH, then add phenolphthalein (it turns pink).
2. **Record the initial reading** — tap *Eye level* so your eye is level with the meniscus, then record.
3. **Titrate** — open the tap, swirl the flask, and go drop by drop when the pink starts to fade.
4. **Record the final reading** — close the tap at the end point and read the burette again at eye level.
5. **Repeat** — do a rough trial, then accurate trials until two agree within 0.10 cm³. Open the lab report.

Controls in the 3D view: drag to rotate, scroll to move up/down the burette, Ctrl + scroll (or pinch) to zoom, or use the ▲ ▼ ＋ － buttons.

## How to use (alkali metals lab)

Everything is done with the objects on the bench. Hover to see what you can use; tap **📋 Guide** if you get stuck.

1. **Goggles** — click the goggles on the bench.
2. **Water** — drag the hot-plate knob to set the temperature, then press and hold the beaker to pour.
3. **Metal** — click a bottle to open it, pick up the forceps, then click the open bottle to take out the metal.
4. **Cut** — pick up the knife, point at the metal and click where to cut (a live line shows the size in mm).
5. **Dry and drop** — with the forceps, put the piece on the filter paper, then click the water to drop it in.
6. **Test and compare** — dip red litmus paper in the water, repeat with the other metals, then rank them and open the report.

## How to use (Mystery Salt lab)

Each session gives you a new unknown sample and a short real-world case (for example, clear water from a market roof tank).

1. **Goggles** — click the goggles on the bench.
2. **Sample** — click the sample bottle to take its dropper, then click three test tubes (1 click = 1 cm³).
3. **Test** — take the NaOH dropper and click tube 1 once per drop. Click a tube with empty hands to shake it. Add a few drops first, then keep going to excess (about 10 drops). Repeat with NH₃ in tube 2 and KI in tube 3.
4. **Notebook** — write what you saw. Suspects that don't match your notes are crossed out.
5. **Solve** — pick the ion. If you're right, the case file is stamped **CASE SOLVED** and you can open your report.

## How to use (electrolysis lab)

1. **Goggles** — click the goggles on the bench.
2. **Solution** — click a bottle to pour it into the cell (dilute H₂SO₄, dilute NaCl, concentrated NaCl or CuSO₄).
3. **Electrodes** — take a carbon rod, the copper plate or the iron key from the tray and click the red (+) or black (−) holder.
4. **Switch on** — click the switch on the power supply. LOW/HIGH sets the current.
5. **Test the gases** — place a test tube over an electrode, wait for it to fill, then hold the glowing splint, lighted splint or moist blue litmus at the tube.
6. **Missions** — split water, make chlorine, keep the CuSO₄ blue, and copper-plate the key (clean it with sandpaper first, and plate slowly).

## Mistakes the lab can detect

| Mistake | Real effect in the lab |
|---|---|
| Not swirling the flask | The pink fades too early — a false end point |
| Pouring fast near the end point | Usually leads to overshooting |
| Overshooting the end point | Titre too high |
| Stopping too early | Titre too low |
| Parallax error (eye above or below the meniscus) | Recorded reading too low or too high |
| Reading from too far away | Reading is not accepted |
| **Alkali lab:** no safety goggles | Hot alkali sprays near the eyes (red flash) |
| Picking up the metal with bare hands | It reacts with the water on the skin and burns |
| Cutting a piece that is too big | Violent reaction; sodium can catch fire, potassium can explode |
| Hot water / trough too full | Reaction too violent / alkali splashes over the side |
| Not drying off the paraffin oil | Smoke, and the observations are not accurate |
| Changing size, water volume or temperature between metals | Unfair test: the metals can't be compared |
| **Mystery Salt:** no goggles | NaOH and ammonia can splash into the eyes (red flash) |
| Pressing and holding the dropper | Many drops squirt in at once, skipping the "few drops" stage |
| Two reagents in one tube | The result is murky and can't be trusted |
| Never shaking the tube | The precipitate only shows at the top and can be missed |
| Too much sample in a tube | Hard to shake, and needs far more drops to reach excess |
| Writing observations that don't match the test | Flagged in the report, which asks the student to repeat it |
| **Electrolysis:** no goggles | Acid and gases near the eyes |
| Changing the set-up with the power on | Sparks and shocks: the change is blocked until switched off |
| Key on the anode (+) | The key dissolves instead of being plated |
| Key not cleaned with sandpaper | Patchy copper coat |
| High current while plating | Dark, powdery coat that rubs off |

## Why it's different

- **100% free**, runs in any modern browser, no installation
- **No login and no student data collected**
- Built around the **Malaysian KSSM syllabus**, in **Bahasa Melayu and English**
- Mistakes are part of the learning, not hidden

## Tech stack

All free and open source:

- [Vite](https://vite.dev/) + [React](https://react.dev/) + TypeScript
- [Tailwind CSS](https://tailwindcss.com/)
- [three.js](https://threejs.org/), [@react-three/fiber](https://r3f.docs.pmnd.rs/) and [@react-three/drei](https://drei.docs.pmnd.rs/) for 3D
- [Recharts](https://recharts.org/) for live graphs
- [Zustand](https://zustand.docs.pmnd.rs/) for state
- Self-hosted fonts from [Fontsource](https://fontsource.org/)

## Run it locally

You need [Node.js](https://nodejs.org/) (LTS version).

```bash
git clone https://github.com/Khathera/makmalmaya-virtual-lab.git
cd makmalmaya-virtual-lab
npm install
npm run dev
```

Then open the link shown in the terminal (usually http://localhost:5173).

### Live site

Every push to `main` is built and published automatically by Vercel.

To make a production build:

```bash
npm run build
npm run preview
```

## Project structure

```
src/
  components/   UI and 3D components
  pages/        Home, Lab and Report pages
  sim/          Simulation and error-engine logic (plain TypeScript)
  store/        App state (language, accessibility settings)
  i18n/         Bahasa Melayu and English text
  config/       App name and experiment settings
```

## Team United — Albukhary International University

- Khathera Rezaie (Team Leader)
- Ehsanul Hoque
- Elias Nashwan Mohammed Al-sumairi

Built for **Youth Tech Asia Challenge (YTAC) 2027**, Inno-Pro category — theme *"Enhancing Teaching & Learning"*.

---

*Experiment values and lab-report format follow the KSSM syllabus and are being checked against the official textbook and teacher guidance.*
