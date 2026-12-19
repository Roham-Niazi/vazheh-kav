# Project Data

Raw datasets and generated Parquet files are excluded from Git. The paths and schemas below reflect the tracked notebooks; the raw files themselves are not distributed here.

## Offensive-detection inputs

| Source repository | Local file | Required structure | Labels used |
|---|---|---|---|
| [Naseza](https://github.com/amirivojdan/naseza) | `naseza.json` | JSON records with `text` and `label`; label is a list | Single-label `Normal` and `Offensive` records |
| [Pars-OFF](https://github.com/KamyarDarvishi/Pars-OFF) | `Pars-OFF_all.csv` | UTF-8 CSV with `tweet` and `level_a` | `NOT` and `OFF` |

The current notebook combines these sources, removes blank texts, conflicting labels and duplicates globally, repeats the audit after preprocessing, and samples 5,500 comments per class with seed 18. It reserves 20% for test (2,200 comments) and uses five training folds. `level_b` and `level_c` are not used. This local split is not an official benchmark split.

## Reviewed lexicon

The notebook reads `data/Pars-OFF_KEY.txt`. Despite its filename, this is a **project-reviewed derivative of the Pars-OFF lexicon**, not the original upstream list. It was reviewed for this project and selected words were removed. The upstream authors should not be credited with these project-specific edits.

The notebook uses this reviewed list as-is, without an automatic training-percentage filter, and exports it to [`web/services/models/offensive_detection_lexicon.txt`](../web/services/models/offensive_detection_lexicon.txt). That tracked export is the vocabulary loaded by Django. To reproduce the lexicon experiment from the repository, copy this export to `data/Pars-OFF_KEY.txt`; downloading the untouched upstream list would not reproduce the reviewed vocabulary.

Normalization uses [Hazm](https://github.com/roshan-research/hazm); complete-token/phrase matching is defined in the notebook and service. The lexicon is separate from the calibrated ML pipeline and does not change its probabilities. Its earlier edits were informed by exploratory work; the repository does not contain a complete word-by-word removal history.

## Recommendation data: Digikala Comments and Products Dataset

| Property | Details |
|---|---|
| Source | [Digikala Comments and Products on Kaggle](https://www.kaggle.com/datasets/radeai/digikala-comments-and-products) |
| Language | Persian |
| Data Type | E-commerce comments and product information |
| Purpose | Recommendation prediction and experimentation |

This dataset provides Persian e-commerce comments and related product information. The Kaggle page describes a collection of more than 6 million comments and 1.2 million products. These figures, as well as the available files and columns, may change between dataset versions.

### Required File

The relevant project notebook currently expects the comments CSV at:

```text
data/digikala-comments.csv
```

Download the comments file from the [Kaggle dataset page](https://www.kaggle.com/datasets/radeai/digikala-comments-and-products).

If the downloaded file has a different name, rename it to `digikala-comments.csv` or update the corresponding input path in the notebook.

Keep product information files separate unless a notebook explicitly requires them.

## Generated recommendation data

[Data preparation](../notebooks/recommendation%20detection/prepare_data.ipynb) writes `train.parquet` (7,995 rows) and `test.parquet` (1,999 rows). Both contain `source_row`, `body`, `processed_body`, and `recommendation_status`. Training rows also contain `fold`.

The fine-tuning experiments use the same 1,599 validation comments from fold 0. [ALBERT](../notebooks/recommendation%20detection/fine_tuned_albert.ipynb) normalizes the stripped `body` with Hazm and trains on all 6,396 remaining comments. [Laya](../notebooks/recommendation%20detection/fine_tuned_laya.ipynb) uses stripped raw text and reserves 400 of those comments for calibration, leaving 5,996 for weight updates.

The [comparison notebook](../notebooks/recommendation%20detection/compare_and_export.ipynb) evaluates classification on all 1,999 test comments. For timing, it samples 100 of those comments with seed 18 and reuses them across all five models.

## Attribution and usage

Dataset and original lexicon rights remain with their respective owners; the project's MIT license does not grant rights to third-party data. Consult the source repositories linked above for dataset access, attribution requirements, and usage terms. Keep upstream attribution with downloaded data and distinguish it from the project's reviewed lexicon derivative.
