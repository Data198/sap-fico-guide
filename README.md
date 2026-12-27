# SAP FICO configuration guide

Learn SAP FICO configuration in the order you'd actually do it. Every step shows the T-code, the SPRO path, why it matters, what must be done first, the key fields and the table to check in SE16N.

**[Try the live demo](https://data198.github.io/sap-fico-guide/)**: no install, no sign-up. Your ticks stay in your own browser.

![A configuration step: OBYC BSX with its SPRO path, prerequisites, key fields and table](docs/step.png)

## What's inside

- **369 FICO steps in 22 modules**, from the enterprise structure to CO month-end closing, plus 8 ABAP basics steps
- **India localisation**: GST with TAXINN, and TDS with extended withholding tax
- **Integration steps**: OBYC for FI-MM, VKOA for FI-SD
- **"Needs first" links** on every step that depends on another, and a map of how the modules connect
- **Five fictional practice companies**: two car dealers, a fleet leasing company, a manufacturer and a Dubai trader, so each build teaches something new
- **Two revision modes**: flashcards, and "put the steps in order"
- **Your own notes**: edit any step, add steps, and mark the ones you've verified in your system

| Modules | Flashcards |
|---|---|
| ![Module overview with progress](docs/home.png) | ![A revision flashcard with the answer shown](docs/revise.png) |

## How far to trust it

I'm learning SAP FICO, and I built this guide for myself with AI help (Claude). So far I've worked through about 33 steps in an ECC practice system: the enterprise structure, most of the general ledger configuration and the controlling basics. The rest is a draft, and some T-codes, paths or tables will be wrong or differ in your release.

That's why every step starts as **unverified**. Check it in your own system, then mark it verified.

**Found a mistake?** Please [open an issue](https://github.com/Data198/sap-fico-guide/issues) with the step name and what your system shows. Corrections from working consultants are especially welcome.

## Run it on your computer

You need Python 3.10+ and Node.js 20+. Your progress is saved as a file, so it survives clearing the browser.

**Windows** (PowerShell):

```powershell
git clone https://github.com/Data198/sap-fico-guide.git
cd sap-fico-guide
.\start.ps1
```

If Windows blocks the script, use `powershell -ExecutionPolicy Bypass -File .\start.ps1`.

**macOS or Linux:**

```bash
git clone https://github.com/Data198/sap-fico-guide.git
cd sap-fico-guide
sh start.sh
```

Then open http://localhost:8010. The first start takes a minute or two while it installs and builds.

## How it's built

React, TypeScript and Vite in front, FastAPI behind, and plain JSON files instead of a database. The content is in [`content/modules`](content/modules), one file per module, so you can correct a step without touching any code.

## Disclaimer

This is an independent learning project. It is not affiliated with or endorsed by SAP SE. SAP, ABAP and S/4HANA are trademarks of SAP SE. All companies, people and figures in the examples are fictional.

## Licence

[MIT](LICENSE)
