# BRCA1 protein explorer — KAN-9

A browser-based research viewer for the frozen ClinVar snapshot. It is a reference-protein visualization, not a prediction of mutant structures or a clinical interpretation tool. No classifier or test split is created here.

## Run locally

From the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory viewer
```

Open <http://127.0.0.1:8000/>. The browser needs WebGL and internet access: it loads 3Dmol.js 2.5.5 from cdnjs, structures from AlphaFold DB and RCSB PDB. These services will see the browser's network request. No ClinVar rows or search selections are sent to these services by the viewer. Keep the terminal running while using the page. Opening the HTML directly as a file is not supported. When changing `app.js`, update its version query in `index.html` so returning browsers load the matching script.

## GitHub Pages

The [deployment workflow](../.github/workflows/deploy-viewer.yml) checks pull requests targeting `main` and publishes the `viewer/` directory after validation on `main`. Set the repository's **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The public site is <https://alexbotkova.github.io/meet-eu-brca1/>. The page and its published files are publicly accessible; it still needs WebGL and access to the external services described above. The workflow can also be started manually from a selected branch in the Actions tab: this publishes that branch to the same public URL and replaces the current live version. Run it from `main` to restore the `main` version.

## Interactions

- Drag to rotate, scroll to zoom and Ctrl-drag to translate. Zoom to a single human position or select a residue on the structure. A magenta sphere and a residue-number label mark the selected position.
- Use **Color by** to switch between confidence/structure coloring, ClinVar classifications, exploratory conservation and the proposed data split. The classification checkboxes allow any combination; initially pathogenic/likely pathogenic and benign/likely benign are selected. Uncertain, conflicting and unclassified records are initially hidden, so the displayed count makes clear that none of the 4,606 target records match until the relevant categories are selected.
- Choose **Proposed data split** under **Color by** to see labelled reference positions as train (blue), validation (orange) or test (purple), with spheres to make individual positions visible. Gray means no labelled reference assignment at that position. The count reports positions in the currently visible structure and regions, not variants. Classification filters do not affect this overlay. Click or search a position to see its assignment; the gold selection sphere can cover its split color.
- This overlay uses the proposal below, which is **not pre-registered or team-approved**. The assignment applies to the labelled reference variants at a position, not to prediction targets or other records there. Neighbouring positions can be assigned to different sets. The mouse structure shows the corresponding human assignment at aligned positions, not a mouse split. The existing details panel can reveal reference classifications, including test labels; do not use held-out outcomes to select features or tune a model.
- In classification mode, a position matching one selected category has that category's color. If multiple selected categories occur at a position, separate colored dots mark it. Dot positions are offset for visibility and do not represent variant structures or imply that the same variant has all those labels. Click a dot or residue to inspect the individual records. Gray means no selected match or an overlap represented by dots; it does not mean benign. Unchecking every category gives no matches.
- Open **ClinVar filters** beside the evidence tracks to choose classifications; the filter applies to the ClinVar track, 3D coloring and markers, and details table. Counts distinguish matching records and positions in the entire frozen snapshot, the number of matching prediction targets, and records and positions present in the currently selected structure and visible regions. A count is of ClinVar records, not necessarily unique protein substitutions.
- **Evidence by human position**, above the structure viewer, shows aligned conservation, human AlphaFold pLDDT and ClinVar category tracks independently of the 3D color mode. The full-protein tracks align with the region bar; a zoomed track range has its own labeled position axis. When regions are selected, a translucent gray overlay dims unselected positions in all tracks; grouped boundary columns are dimmed in proportion to their unselected residues. With no region selections all positions remain undimmed. This overlay is distinct from gray for unavailable or coverage-filtered conservation data. A screen column can group neighboring residues: conservation and confidence columns show all distinct color bands present, without averaging; ClinVar rows show each selected category represented anywhere in the group. A blank ClinVar column means no selected record, not evidence that no variant exists. Click a grouped column to narrow the tracks, then click an individual position to inspect it. Use **Full protein** to reset the track window, or **Zoom to residues** for keyboard-accessible residue inspection. Zooming or selecting a residue in the 3D view does not change the track range; only track navigation changes it. Track ranges are independent of structure visibility.
- **ClinVar markers on 3D** optionally overlays a clickable colored marker for each selected category at each visible mapped position. Markers are offset display annotations, not mutant structures; multiple colors can arise from separate records. Full-protein overlays can be crowded. The selected-position sphere is separate. Human reference tracks, scores and pLDDT remain human data on experimental or mouse views; they do not measure those structures' confidence.
- **Zoom to** focuses the camera on a representative residue within RING, coiled-coil or BRCT. If that residue is hidden or unavailable in the selected structure, its details explain why it cannot be shown.
- **Zoom to residues** frames one or more human BRCA1 positions or inclusive ranges, for example `61, 1650-1700, 1750`. A single position also selects the residue and opens its details, including when it is hidden or unavailable in the current structure. A range or list opens a scrollable list of every requested residue; choose one to inspect its details. Hidden or missing positions remain listed and labeled. It does not change region visibility. Residues hidden by the current selection or absent from the current structure are listed separately; if none are visible, the camera stays in place. The mouse coiled-coil view uses the documented mapping from human positions to mouse construct positions.
- After entering a zoom target, **Gray outside zoom focus** is available and initially on. It colors the rest of the visible protein gray and suppresses other ClinVar markers outside the target; switch it off to restore the current 3D colors and markers. If no requested residue is visible, the viewer does not gray the entire structure. **Clear zoom focus** removes the focus, list and selected marker without changing the region selection or camera. These are display controls, not evidence classifications.
- Under **Show regions**, choose any combination of **RING domain** (1–110), **Disordered region** (110–1640, excluding the displayed coiled-coil and candidate helix ranges), **Coiled-coil** (1390–1420), and **Tandem BRCT repeats** (1640–1863), following the approximate ranges in section 6 of the [course guide](../Docs/brca1_variant_project_plan.pdf). The disordered-region preset excludes 372–390, 849–863 and 1390–1420; select those separately with the predicted-helices or coiled-coil controls. The inclusive navigation ranges still overlap at 110 and 1640. The course data documentation also lists a coiled-coil boundary of 1391–1424, broader than the viewer preset, so positions 1421–1424 remain in the disordered-region selection. These controls are not residue-by-residue disorder annotations. **Predicted helices** (372–390 and 849–863) is an additional selection of candidate AlphaFold secondary structures, not experimentally confirmed structures; their confidence is mostly low. Region choices change visibility without moving the camera. With no choices active, the full protein is shown; **Show full protein** clears them all.
- Drag across the sequence track or enter inclusive human reference positions and select **Apply range** to add one custom range to the active regions. Applying another range replaces the previous custom range; **Remove custom range** removes it. The track gives an approximate selection and the numbered inputs allow exact boundaries.
- Selections persist when changing structures. The coverage message reports the intersection with modeled residues; an empty selection can still show a binding partner if **Show partners** is checked. If a searched residue lies outside the currently visible regions, its records remain visible with a warning. These ranges are navigational choices, not an assertion that other residues have no function.
- Individual records remain separate even when different DNA changes produce the same amino-acid substitution. Each record links to ClinVar, whose live page may have changed since the frozen snapshot.
- For 7K3S, human positions 1394–1423 map to mouse construct numbering 15–44; the panel reports the reference differences. The human records describe homologous positions only. The PDB parser displays its first NMR model, not the complete ensemble.

## Data preparation and validation

The split overlay uses a copy of [`results/split_policy.tsv`](../results/split_policy.tsv) from [`feature/kan-4-data-split` at commit `8aa654af391948154051040a62cce6255463a356`](https://github.com/alexbotkova/meet-eu-brca1/blob/8aa654af391948154051040a62cce6255463a356/results/split_policy.tsv), SHA-256 `560ce6b369e531aafd35e7d15fbed378fc9767ed37b2ba54f353103ade0a8dfd`. This is a fixed copy for display, not an automatically updated split. Run `python3 scripts/prepare_viewer_split.py` to validate the 696 assignments against the frozen reference and viewer records and reproduce `viewer/split.json`. The script rejects missing, duplicate, mismatched or conflicting position assignments and verifies the pinned input hashes. If the team changes the proposal, review and deliberately update the pinned source, checks and output together. If split data cannot load, the rest of the viewer remains available and the split option is disabled.

`variants.json` is a generated derivative of `Data/brca1_clinvar_2026-10-05_all.tsv`, not a replacement for it. It preserves each single-amino-acid-substitution record, including unclassified records. The 75 records that are not single substitutions on the reference transcript cannot be mapped as single substitutions and are omitted from the viewer, not deleted from the source. All 4,606 prediction targets remain represented. The model's reference residue agrees with all 6,388 mapped records; this validates their amino-acid references against the model but is not an independent verification of every transcript or genomic mapping.

To reproduce the JSON, download the exact [AlphaFold P38398 v6 PDB](https://alphafold.ebi.ac.uk/files/AF-P38398-F1-model_v6.pdb) and run:

```sh
python3 scripts/prepare_viewer_data.py --model /path/to/AF-P38398-F1-model_v6.pdb
python3 -m unittest discover -s tests -v
node --test tests/test_residue_zoom.js
node --test tests/test_viewer_regions.js
```

The script verifies the model's SHA-256 and refuses mismatched reference residues, unexpected input counts or a different target count. The JSON records both input hashes. The viewer verifies structure-file hashes before displaying their mappings; if the upstream file changes or cannot be fetched it reports a failure rather than applying stale mappings. These checks require a secure browser context (localhost or HTTPS).

To reproduce the experimental-chain checks as well, install Biopython separately, download [7LYB.cif](https://files.rcsb.org/download/7LYB.cif), [8RS8.cif](https://files.rcsb.org/download/8RS8.cif), and [7K3S.pdb](https://files.rcsb.org/download/7K3S.pdb) into one directory, and run `python3 scripts/check_viewer_structures.py /path/to/structures`.

## Exploratory conservation (KAN-29)

Choose **Conservation** under **Color by** to color human reference positions in five color bands from dark purple (low) to yellow (high) for exploratory reference agreement. Bands are 0–<20%, 20–<40%, 40–<60%, 60–<80% and 80–100%. The 3D view uses lighting for depth, so displayed shades vary across the surface; fog is disabled to reduce distance-related fading. The legend identifies the scale and gray positions. By default all available scores are colored, including positions with gaps; select **Full coverage only** next to the tracks to show incomplete positions in gray on the conservation track and in conservation 3D mode. Unavailable scores are always gray. The compact residue-details readout shows agreement and coverage for the selected position, independently of the color mode. The same human position score is shown for mapped mouse homolog positions; it is not a score calculated for the mouse protein.

**Reference agreement** means: the proportion of selected comparison sequences with the same standard amino acid as the human reference, among those with a standard amino acid at that alignment column. It also shows how many sequences were observed out of the selected total, plus gaps and ambiguous symbols. Gaps and ambiguous symbols are excluded from the denominator, not treated as mismatches. If no sequence is observed, the score is unavailable. The same position-level value applies to all substitutions at a position; it is not a classification of a variant.

This is a preliminary, unweighted identity statistic, not a validated evolutionary rate or a clinical score. The supplied alignment includes other RING-containing proteins; the current selection includes only eight sequences annotated as mammalian BRCA1 homologs. Selection based on headers has not been independently validated, related sequences are not independent, and the alignment origin, construction method, and redistribution rights are unknown. Coverage alone does not establish alignment quality. Do not treat these values as the KAN-11 conservation dataset. Coordinate any replacement with [KAN-11](https://meeteu.atlassian.net/browse/KAN-11) and document its source, selection and limitations.

The unmodified supplied alignment is [readseq-2.cgi](../analysis/conservation/readseq-2.cgi), a protein FASTA despite its extension. Its SHA-256 is `a10bef8db10a3d691676d4046c30769944582be2d4c11d9dfc531f15794f3a79`. The [sequence list](../analysis/conservation/selected_sequences.txt) records the exact eight comparison IDs; the human reference is `P38398_2`. The generated file records the input hash and selected headers. Its ungapped reference agrees with the viewer's 1,863-amino-acid sequence, which is already checked against mapped ClinVar reference residues. The file's source, retrieval details and permission for redistribution must be confirmed before publishing it.

To regenerate the present preview from the repository root:

```sh
python3 scripts/prepare_conservation.py \
  --alignment analysis/conservation/readseq-2.cgi \
  --reference P38398_2 \
  --sequences analysis/conservation/selected_sequences.txt
```

To use another **already aligned protein FASTA**, create a text file listing the comparison sequence IDs (the first word after each `>`), one per line; leave out the human reference. Then run:

```sh
python3 scripts/prepare_conservation.py --alignment /path/to/aligned.fasta \
  --reference HUMAN_FASTA_ID --sequences /path/to/selected_ids.txt
```

The command writes `viewer/conservation.json` by default; `--output` chooses a different destination. Review the new sequences and provenance before using the generated values: the script does not identify orthologs or align unaligned sequences. It rejects duplicate or missing IDs, unequal alignment lengths, unsupported symbols and a human reference that differs from the viewer's sequence. Standard amino acids count as observed; `-` is a gap and `X`, `B`, `Z`, `J`, `U`, and `O` are reported as ambiguous. Once regenerated, reload the browser. The viewer validates position and residue mapping and counts; if the JSON is missing or invalid it shows conservation as unavailable while keeping other viewer features usable. The browser requests fresh conservation data on reload.

Run the Python and JavaScript tests below to check generation and display:

```sh
python3 -m unittest discover -s tests -v
node --test tests/test_*.js
```

## Structure provenance and mapping

| Structure | Source and display | Reference mapping checked for displayed chain |
|---|---|---|
| AF-P38398-F1 v6 | [AlphaFold DB](https://alphafold.ebi.ac.uk/entry/P38398), human predicted monomer, PDB | Chain A residues 1–1863; pLDDT read from PDB B-factor field. |
| 7LYB | [RCSB](https://www.rcsb.org/structure/7LYB), human, cryo-EM 3.28 Å; BRCA1 and BARD1 only | Author chain M residues 4–97: 94/94 residues agree with the AlphaFold human reference. BARD1 is author chain N. |
| 8RS8 | [RCSB](https://www.rcsb.org/structure/8RS8), human, X-ray 1.31 Å; BRCA1 and RIF1 peptide | Author chain A residues 1650–1859: 210/210 agree with the human reference. Peptide is author chain E. |
| 7K3S | [RCSB](https://www.rcsb.org/structure/7K3S), mouse, solution NMR; first model | Mouse BRCA1 chain A construct 15–44 corresponds to human 1394–1423; 24/30 identical. Differences human → mouse: D1398A, Q1401K, H1402Y, E1413H, H1421R, S1423N. PALB2 is chain B. |

Human-chain checks compare the experimental coordinates' resolved amino acids with the AlphaFold sequence at matching author numbers. The mouse mapping comes from a local sequence alignment and should be interpreted as a homology comparison. The app displays separate structures; it does not superimpose them. Other partner chains, ligands and unresolved residues are not necessarily shown. No claim is made about the relative global positions of independently folded regions.

## Known limitations

- Requires a functioning internet connection and external services; no offline bundle is included.
- Local structure files are not bundled. Exact hashes protect mappings but an upstream revision will require an intentional review.
- Clicking and rendering depend on WebGL and browser support. Classification colors are not a pathogenicity prediction and do not express biological evidence strength.
- The 7K3S mouse mapping is only exposed for the 30 aligned residues. No human structure or human mutation structure is inferred from it.
