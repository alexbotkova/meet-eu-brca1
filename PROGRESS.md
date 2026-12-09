# Project progress

Last updated: 2026-12-09. This is a shared summary of verified work, not an automatic record of everything each person has done. Check linked Jira issues, branches and pull requests for current status. Add a short dated entry after substantive work and link to evidence; do not attribute or mark work complete without confirmation.

## Current status

- **Course materials:** copied from the public course repository's `main` at commit `602247e3155700aa2d306fd92d3378fd0286d49f`. The source snapshot contains the frozen ClinVar files, course PDFs and a BRCA1 alignment. The copy has no upstream Git history.
- **Split:** position grouping and domain / neighbour handling are tracked in [KAN-5](https://meeteu.atlassian.net/browse/KAN-5) and [KAN-10](https://meeteu.atlassian.net/browse/KAN-10). A pre-registered split file was not found in the supplied materials; confirm team status before stating otherwise.
- **Features:** work is planned in the [Features epic](https://meeteu.atlassian.net/browse/KAN-12). The supplied alignment should be inspected before deciding whether to build another.
- **Visualisation:** an interactive BRCA1 protein viewer is tracked in [KAN-9](https://meeteu.atlassian.net/browse/KAN-9).
- **Baselines, classifier and final predictions:** no implementation or results are included in this initial copy; confirm team status before making claims about work elsewhere.

## Recent work

### 2026-12-09 — Explorer recovery and integration preview

- **Work:** Restored the supplied alignment after checking its recorded SHA-256, regenerated the exploratory conservation data, and prepared the recovered explorer alongside the proposed split overlay from main.
- **Evidence:** [viewer](viewer/README.md), [conservation preparation](scripts/prepare_conservation.py), [split mapping](scripts/prepare_viewer_split.py), and viewer interaction tests.
- **Next / blockers:** Review the integrated viewer; verify the alignment's origin, quality and redistribution rights before publication. Conservation remains exploratory and the split remains a proposal.

### 2026-12-06 — Evidence track layout

- **Work:** Restored full-width conservation, AlphaFold confidence and ClinVar evidence tracks above the structure and placed region controls beside the structure on wider screens.
- **Evidence:** [viewer layout](viewer/index.html), [styles](viewer/styles.css) and [interaction instructions](viewer/README.md#interactions).
- **Next / limitations:** Review the layout with the team; the exploratory conservation limitations remain.

### 2026-12-02 — Zoom focus and residue list

- **Work:** Added a contrasting labeled selected-residue marker, optional gray-out of the 3D structure outside the requested zoom positions, and a scrollable list of all residues in a zoomed range.
- **Evidence:** [viewer interaction instructions](viewer/README.md#interactions), [viewer implementation](viewer/app.js), and [zoom-focus tests](tests/test_zoom_focus.js).
- **Next / limitations:** Review the display with the team. Gray-out is a visual aid, not a biological classification; the exploratory conservation and coiled-coil boundary limitations remain.

### 2026-12-02 — Disordered-region navigation

- **Work:** Renamed the viewer's middle-region preset to Disordered region and excluded the displayed coiled-coil and candidate helix ranges, retaining their separate controls.
- **Evidence:** [viewer instructions](viewer/README.md#interactions), [region selection tests](tests/test_viewer_regions.js), and [structure notes](Docs/BRCA1_STRUCTURE_NOTES.md).
- **Next / limitations:** These are navigation presets, not residue-level disorder annotations. The course data's coiled-coil range extends to 1424, while the viewer exclusion ends at 1420; reconcile boundaries before interpreting the preset biologically.

### 2026-12-02 — Exploratory conservation preview (KAN-29)

- **Work:** Prepared a reproducible, unweighted reference-agreement preview from eight sequences annotated as mammalian BRCA1 homologs, and added a five-band conservation coloring mode with an optional full-coverage filter and a compact score and coverage readout to the viewer. Added aligned human-position tracks below the region bar for conservation, AlphaFold confidence and selected ClinVar categories, with translucent masking of unselected regions, track navigation independent of 3D zoom, optional 3D ClinVar markers and collapsible filters. Single-position zoom also opens residue details. This is exploratory position-level evidence, not variant classification or the validated KAN-11 dataset.
- **Evidence:** [method and regeneration instructions](viewer/README.md#exploratory-conservation-kan-29), [generator](scripts/prepare_conservation.py), [input and sequence selection](analysis/conservation/), and [viewer data](viewer/conservation.json).
- **Next / blockers:** Confirm alignment origin and redistribution permission; review sequence selection and alignment quality with KAN-11 before relying on or publishing the scores.

### 2026-12-01 — Proposed split overlay in the protein explorer

- **Work:** Added a train / validation / test position overlay for the proposed labelled-reference split, with visible-position counts and residue details. Prediction targets are not assigned by the overlay. The source remains a proposal pending team approval and neighbour/domain decisions.
- **Evidence:** [viewer instructions and source provenance](viewer/README.md), [pinned split copy](results/split_policy.tsv), [mapping preparation](scripts/prepare_viewer_split.py), [mapping tests](tests/test_viewer_split.py) and [viewer data](viewer/split.json).
- **Next / blockers:** Review with the team and reconcile with any later split changes before treating it as pre-registered. Reference classifications remain visible in the explorer and must not be used for held-out test tuning.

### 2026-12-01 — Guide-aligned viewer regions

- **Work:** Matched the viewer's named region selections to the course guide's approximate ranges, retaining candidate helices as an additional model-based selection.
- **Evidence:** [viewer documentation](viewer/README.md), [region tests](tests/test_viewer_regions.js), and [course guide](Docs/brca1_variant_project_plan.pdf), section 6.
- **Next / blockers:** Review and merge the viewer change; experimental structures cover only parts of the selected ranges.

### 2026-11-30 — Manual viewer deployment

- **Work:** Updated the [Pages workflow](.github/workflows/deploy-viewer.yml) to allow a manual run from a selected branch after validation. Such a run replaces the live Pages site; running it from `main` restores the main-branch version.
- **Next / blockers:** Verify the manual deployment of [PR #4](https://github.com/alexbotkova/meet-eu-brca1/pull/4) and review the viewer before merging.

### 2026-11-27 — Zoom to chosen residues

- **Work:** Added a viewer control to zoom to single human BRCA1 positions, ranges or combinations while preserving visibility selections and reporting unavailable or hidden residues.
- **Evidence:** [viewer documentation](viewer/README.md), [zoom tests](tests/test_residue_zoom.js), and [viewer code](viewer/app.js).
- **Next / blockers:** Review the change locally; the feature branch has not been proposed for merging.

### 2026-11-26 — Viewer deployment preparation

- **Work:** Prepared a GitHub Actions workflow to validate the viewer and publish its static files to GitHub Pages after changes reach `main`. Set the repository's Pages source to GitHub Actions.
- **Evidence:** [deployment workflow](.github/workflows/deploy-viewer.yml) and [viewer deployment instructions](viewer/README.md).
- **Deployment check:** The workflow was merged in [PR #2](https://github.com/alexbotkova/meet-eu-brca1/pull/2). Validation passed, but the [first deployment](https://github.com/alexbotkova/meet-eu-brca1/actions/runs/45904226103) failed because GitHub could not find the artifact immediately after upload. A follow-up separates upload and deployment into dependent jobs.
- **Next / blockers:** Review and merge the deployment fix, then verify the first successful deployment.

### 2026-11-25 — KAN-9 viewer prototype

- **Work:** Added a browser-based BRCA1 reference-protein explorer with AlphaFold confidence, frozen ClinVar record filtering, residue search and separate human experimental and mouse homolog views. The dataset itself and split policy are unchanged.
- **Evidence:** [viewer documentation](viewer/README.md), [data preparation](scripts/prepare_viewer_data.py), [structure checks](scripts/check_viewer_structures.py) and [dataset tests](tests/test_viewer_data.py). The 6,388 single-substitution records map without reference-residue mismatches; all 4,606 targets are included. Human 7LYB and 8RS8 resolved sequences match their respective displayed regions; 7K3S differs at six of 30 aligned mouse residues.
- **Next / blockers:** Review the prototype and its classification display with the team; it requires network access and WebGL. Interactive overlay, publication and final project integration are not included.
- **Interface update:** Reworked the prototype into a compact viewer with a sequence navigation strip and a tabular residue-details panel, following user feedback.
- **Workflow:** Renamed the local work branch to `feature/kan-9-protein-viewer` and updated [CONTRIBUTING.md](CONTRIBUTING.md) to use tool-neutral branch and commit descriptions.
- **Range selection:** Added separate zoom shortcuts and combinable region-visibility controls, including a custom human-residue range; partial or missing experimental coverage is reported in the viewer. The two candidate low-confidence AlphaFold helices (372–390 and 849–863) are selectable separately from the remaining regions; neither selection is an experimental disorder annotation. Updated the script URL version to prevent browsers from pairing the new buttons with cached old region logic.
- **Classification display:** Added multi-select classification filters, separate colored markers for positions with multiple selected categories, and dataset / visible-structure counts, including prediction-target coverage.
- **Research notes:** Added [BRCA1 protein structure notes](Docs/BRCA1_STRUCTURE_NOTES.md) covering the selected experimental structures, AlphaFold confidence and current uncertainties; linked them from the project README.

### 2026-11-24 — Repository setup

- Prepared a history-free team copy of the course materials and initial planning / collaboration documents. Created the public GitHub repository and verified that the main-branch protection rule applies. The initial project setup is being proposed in a pull request.
- Existing local paper guides and downloaded papers in the separate `shared-material/BRCA1-key-references/` folder were not automatically copied into this repository.

## Next actions

- Agree and pre-register the split policy before model fitting.
- Inspect the supplied MSA, document its origin and evaluate its suitability for conservation analysis.
- Identify and assess two baseline predictors and investigate assay data and coverage.
- Decide the prediction unit and variant-specific output strategy.

## Open questions and blockers

- Team access and the merge of the initial setup pull request need to be arranged.
- Split proportions, neighbouring-position handling and domain treatment are undecided.
- Coverage and data overlap for external scores and assays have not yet been established in this repository.

## Entry template

### YYYY-MM-DD — contributor (if known)

- **Work:** concise description of what was done.
- **Evidence:** issue, commit / PR, file or reproducible result.
- **Next / blockers:** remaining work, uncertainty or relevant decision.
