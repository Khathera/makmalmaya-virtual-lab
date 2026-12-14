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
| Acid–base titration (Form 4 Chemistry) in 3D | 🚧 In progress |
| Real-World Error Engine (overshoot, parallax, not swirling, non-concordant results) | 🚧 In progress |
| Diagnosis panel | 🚧 In progress |
| One-click KSSM lab report | 🗓️ Planned |
| Free fall (Form 4 Physics) | 🗓️ Planned |
| Teacher Monitor dashboard | 🗓️ Planned |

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
