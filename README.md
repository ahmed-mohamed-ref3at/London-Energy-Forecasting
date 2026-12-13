<p align="center">
  <img src="docs/banner.svg" alt="Hindcast London - electricity forecasting - Noura Maher" width="100%">
</p>

<h2 align="right">PROJECT OVERVIEW <sub>/ 01</sub></h2>

<p align="right">
Hindcast London reconstructs what seven forecasting methods would have predicted at midnight for households in the Low Carbon London smart-meter trial, then keeps every score and explanation so the comparison can be replayed rather than trusted. The target is the average electricity used per complete home-hour in the participating panel, and the results are historical: they do not estimate live or London-wide grid demand.
</p>

---

<h2 align="right">KEY FEATURES <sub>/ 02</sub></h2>

| | |
|:--|:--|
| **One replayable protocol**<br><sub>Every method forecasts from the same issue time with the same eligible origins, so the comparison is like for like</sub> | **Seven methods**<br><sub>Statistical baselines through to machine-learning models, scored on identical windows</sub> |
| **Stored evidence**<br><sub>Predictions, scores and explanation bundles are persisted as artifacts, not recomputed on the fly</sub> | **Explainable results**<br><sub>Per-forecast explanations travel with the prediction and are readable in the app</sub> |
| **Scope stated up front**<br><sub>The README limits what the numbers mean before showing them</sub> | **Layered data**<br><sub>Bronze, silver and gold stages with audit trails, so a number can be traced to source rows</sub> |

---

<h2 align="right">APPLICATION PREVIEW <sub>/ 03</sub></h2>

| Workspace | What you can explore |
|:--|:--|
| **Overview** | The dataset, the household panel and the release scope |
| **Energy analytics** | Consumption profiles, recurring patterns, weather associations, coverage |
| **Comparisons** | The seven methods side by side on the same evaluation windows |
| **Explainability** | Why a given forecast came out where it did |

---

<h2 align="right">SYSTEM ARCHITECTURE <sub>/ 04</sub></h2>

<p align="center">
  <img src="docs/architecture.svg" alt="Data layers through to the React app" width="82%">
</p>

<p align="right"><sub>The app reads stored artifacts through the API; it never trains or refits when you open a page.</sub></p>

---

<h2 align="right">PROJECT STRUCTURE <sub>/ 05</sub></h2>

```text
London-Energy-Forecasting/
├── v2/
│   ├── statistical/        statistical models and their tests
│   ├── ml/                 machine-learning models and their tests
│   ├── web/
│   │   ├── backend/        Express API over the artifacts
│   │   ├── frontend/       React workspace and e2e tests
│   │   └── start-local.js  local launcher for the analytics mode
│   └── out/                persisted predictions, scores and explanations
├── data/                   bronze, silver and gold layers
└── README.md               protocol, scope and results
```

---

<h2 align="right">TECHNOLOGY STACK <sub>/ 06</sub></h2>

| | | | |
|:--|:--|:--|:--|
| **Python**<br><sub>Modelling</sub> | **statsmodels**<br><sub>Statistical models</sub> | **scikit-learn**<br><sub>ML models</sub> | **pandas**<br><sub>Data layers</sub> |
| **Node / Express**<br><sub>API</sub> | **React + Vite**<br><sub>Front end</sub> | **pytest**<br><sub>Python tests</sub> | **npm test**<br><sub>API and e2e</sub> |

---

<h2 align="right">INSTALLATION GUIDE <sub>/ 07</sub></h2>

<details>
<summary><b>1. Install and build</b> - Node and Python</summary>

```bash
git clone https://github.com/nouramaherelamin/London-Energy-Forecasting.git
cd London-Energy-Forecasting
npm ci
npm run build
```
</details>

<details>
<summary><b>2. Start the release workspace</b> - validated historical artifacts</summary>

```bash
npm run start:release      # replay, analytics, comparisons and XAI
npm run dev                # development mode with Vite
```
</details>

<details>
<summary><b>3. Python side</b> - statistical and ML tests</summary>

```bash
pip install -r v2/statistical/requirements.txt -r v2/ml/requirements.txt
python -m pytest -v v2/statistical/tests v2/ml/tests
```
</details>

---

<h2 align="right">TESTING <sub>/ 08</sub></h2>

```bash
python -m pytest -v v2/statistical/tests v2/ml/tests     # models
cd v2/web/backend && npm test                            # API build and tests
cd v2/web/frontend && npm run build && npm run test:analytics
```

<sub>The end-to-end suite needs a built backend, the release artifacts and a compatible Chromium; it accepts `CHROME_BIN` and `API_BASE_URL` overrides. Run the suites and read the output before quoting a pass rate.</sub>

---

<h2 align="right">FUTURE IMPROVEMENTS <sub>/ 09</sub></h2>

<div align="right">

- Publish the evaluation protocol as a short spec so others can add a method
- Add a drift view that compares an incoming panel against the trial period
- Automate artifact regeneration with a fixed seed and a diff check

</div>

---

<p align="center">
  <b>NOURA MAHER ELAMIN</b><br>
  <sub>Computer Science · AI</sub><br>
  <sub><a href="https://www.linkedin.com/in/nouramaherelamin/">LinkedIn</a> · <a href="https://github.com/nouramaherelamin">GitHub</a></sub><br>
  <sub>TEAM PROJECT · FIVE CONTRIBUTORS</sub>
</p>
