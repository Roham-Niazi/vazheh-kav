# VazhehKav | واژه‌کاو

**VazhehKav** analyzes Persian comments using natural language processing and machine learning, with a Django web application for trying the models, collecting comments through an API, and viewing comment statistics.

Each comment is evaluated independently for:

- **Purchase recommendation:** Whether the author recommends buying the product.
- **Offensive content:** Whether the comment contains offensive language.

The recommendation task uses the labels `recommended` and `not_recommended`. The home-page demo displays purchase-recommendation labels.

## 🎬 Demo

Watch VazhehKav in action:

https://github.com/user-attachments/assets/13edd3ca-dcc7-49e5-bc4f-cb7c0aef2784

## Features

- **Interactive analysis:** Submit a Persian comment on the home page and see both prediction scores and their corresponding labels.
- **User accounts:** Register and sign in with a phone number and password, change passwords, and access a personal dashboard.
- **API access:** Each account receives a unique API key for submitting comments.
- **Comment storage:** Store the original text, recommendation and offensive-content scores, an optional tag, and a comment date.
- **Analytics dashboard:** View monthly counts of recommended, not-recommended, offensive, and non-offensive comments over the latest 12 calendar months, including the current month.
- **Tag filtering:** Filter dashboard charts by an exact tag, or view all comments belonging to the signed-in user.

## Models

Both models return scores from **0 to 1**: `recommendation_percent` for purchase recommendation and `offensivity_percent` for offensive content. The interface displays them as percentages. Scores at or above **0.5** are classified as recommended or offensive, respectively. The classifications are independent, so a comment can belong to both categories.

### Offensive Content Detection

The offensive-detection notebook selects a **sigmoid-calibrated LinearSVC** classifier with combined **word and character TF-IDF** features. Word features use 1–2 grams; character features use `char_wb` 3–5 grams. The selected configuration uses `C=0.3` without class weighting; sigmoid calibration uses out-of-fold training scores.

Before inference, the service normalizes Persian text with [Hazm](https://github.com/roshan-research/hazm), removes punctuation and Persian digits, and tokenizes the result. It preserves known verb forms and lemmatizes other words. Whitespace-delimited tokens beginning with `@` are removed. Original emoji sequences and repetitions are protected during cleanup and restored before vectorization; character features can use them.

The vectorizer and classifier are stored together in `web/services/models/offensive_detection_pipeline.joblib`. The service applies text preprocessing before passing the comment to this pipeline.

The training notebook compares five classifiers and multiple feature configurations using five-fold cross-validation, selecting by macro-F1. See [the offensive-detection notebook](notebooks/offensive_detection.ipynb).

### Hybrid Moderation

The service checks a project-reviewed lexicon independently of ML. It matches normalized complete tokens and contiguous phrases, including across punctuation, rather than substrings. The deployed vocabulary is `web/services/models/offensive_detection_lexicon.txt`; its provenance and project-specific edits are documented in [data/README.md](data/README.md#reviewed-lexicon).

- `action` is `review` if the lexicon matches **or** the offensive probability is at least 0.5; otherwise it is `approve`.
- `risk_level` is `high_risk` only when ML predicts offensive; otherwise it is `low_risk`, even if a lexicon match triggers review.
- Lexicon matches do not change model probabilities. Review is a recommendation, not automatic deletion.

### Purchase Recommendation Detection

The web application uses a **fine-tuned Laya model** with the **`jhu-clsp/mmBERT-base`** encoder. Its classification question asks whether the customer recommends buying the product, with two possible labels: `recommended` and `not_recommended`.

This model receives the original comment with surrounding whitespace removed. It does not use the offensive model's [Hazm](https://github.com/roshan-research/hazm) preprocessing. The service computes FP32 raw logits and applies `softmax(logits / temperature)` using the exported temperature of approximately **6.9439**. It reads this setting from `temperature_scaling.json` and applies it explicitly outside Laya.

The checkpoint, tokenizer, question definition, and training report are stored in `web/services/models/recommendation_detection_laya/`.

The recommendation experiments compare five approaches.

| Approach | Method |
|---|---|
| TF-IDF | Word and character features with a selected LinearSVC, followed by sigmoid calibration |
| fastText | Supervised text classification with tuned training parameters |
| Frozen ParsBERT | Fixed ParsBERT embeddings with a selected SVC classifier |
| Fine-tuned Laya | Multilingual encoder fine-tuning with RLCD loss; used by the web application |
| Fine-tuned ALBERT | Persian `shekar-ai/albert-base-v2-persian-zwnj-shiraz-mlm` fine-tuned for binary classification on Hazm-normalized comments |

See the [recommendation notebooks](notebooks/recommendation%20detection) for preparation, training, comparison, and checkpoint export.

## Recorded Evaluation Results

The following results come from saved notebook outputs; they are not new evaluations performed for this README.

### Purchase Recommendation

The comparison notebook evaluates the saved models on **1,999 shared test comments**.

| Approach | Test accuracy | Test macro-F1 |
|---|---:|---:|
| Fine-tuned Laya | 92.20% | 0.9220 |
| Fine-tuned ALBERT (epoch 3) | 92.15% | 0.9215 |
| TF-IDF + calibrated LinearSVC | 90.65% | 0.9065 |
| fastText | 90.05% | 0.9004 |
| Frozen ParsBERT + SVC | 89.59% | 0.8959 |

TF-IDF, fastText, and frozen ParsBERT use five-fold cross-validation for model selection. Laya and ALBERT use fold 0 for validation. Laya also reserves 400 comments for calibration. The test results are exploratory because the test set was inspected during development. The original Laya training data hashes were not retained, so the exact split cannot be verified against the current files.

The [ALBERT experiment](notebooks/recommendation%20detection/fine_tuned_albert.ipynb) selected epoch 3 because its validation loss was substantially lower than at epoch 5 (0.2660 vs. 0.4214) with similar validation macro-F1 (0.9224 vs. 0.9237). ALBERT's probabilities are uncalibrated.

Source: [model comparison notebook](notebooks/recommendation%20detection/compare_and_export.ipynb).

Temperature scaling retains test accuracy of **92.20%**, while test NLL changes from **0.2936 to 0.2650**, binary Brier score from **0.0734 to 0.0705**, and 10-bin ECE from **0.0510 to 0.0082** on the raw-logit evaluation path.

#### Local recommendation latency

The comparison notebook timed one comment at a time, from raw text through preprocessing and inference to class scores. Each model ran five warm-up requests followed by three shuffled passes over the same 100 test comments (300 timed requests). Timings exclude model loading, HTTP handling, and database writes.

| Model | Device | Median (ms) | 95th percentile (ms) |
|---|---|---:|---:|
| fastText | CPU | 0.371 | 0.871 |
| TF-IDF | CPU | 3.325 | 4.425 |
| Fine-tuned ALBERT | Quadro P620 | 16.713 | 26.348 |
| Frozen ParsBERT | Quadro P620 | 18.195 | 27.730 |
| Calibrated Laya | Quadro P620 | 31.667 | 51.514 |

On this hardware, ALBERT's median latency was about half of Laya's. Laya made one more correct prediction across the 1,999 test comments.

#### Previous Laya + LLM experiment

The offline LLM experiment was **removed from the current version of the comparison notebook**. The web application uses Laya alone for recommendation detection. The exported `routing_threshold` remains in the configuration, but neither the notebook nor the web application uses it to route comments.

In the earlier experiment (commit `95e712e`), an external LLM reviewed all 406 comments for which Laya's highest calibrated class probability was below **0.93**. It corrected 57 errors and introduced 52, for a net gain of five correct predictions. The hybrid achieved **92.45% accuracy** and **0.9244 macro-F1** across all 1,999 test comments.

### Offensive Content

The current experiment uses **2,200 balanced test comments** (1,100 per class). These results replace the earlier per-source experiment and are not directly comparable to its scores.

| Method | Accuracy | Macro-F1 | Offensive recall |
|---|---:|---:|---:|
| Calibrated ML only | 83.14% | 0.8312 | 80.18% |
| ML + reviewed lexicon (OR rule) | 83.64% | 0.8363 | 86.09% |
| Reviewed lexicon only | 79.18% | 0.7878 | 65.36% |

The selected uncalibrated configuration achieves training CV macro-F1 **0.8355**. Final ML evaluation and export use sigmoid calibration. Results are exploratory because data and test errors informed earlier development, including lexicon edits.

Source: [offensive-detection notebook](notebooks/offensive_detection.ipynb).

## Technology Stack

| Area | Technologies |
|---|---|
| Backend and API | Python, Django, Django REST Framework |
| Storage | SQLite, Django ORM |
| Model inference and training | Scikit-learn, Joblib, Laya, PyTorch, Transformers, fastText |
| Persian text processing | [Hazm](https://github.com/roshan-research/hazm), Emoji |
| Data preparation and experiments | Jupyter notebooks, Pandas, NumPy, PyArrow, Matplotlib |
| Web interface | Django templates, Bootstrap, jQuery, Chart.js, Notiflix |
| Configuration | python-dotenv |

Dependency versions are recorded in [requirements.txt](requirements.txt).

## Project Structure

```text
vazheh-kav/
├── data/
│   └── README.md
├── notebooks/
│   ├── offensive_detection.ipynb
│   └── recommendation detection/
│       ├── prepare_data.ipynb
│       ├── tfidf_gridsearch.ipynb
│       ├── fasttext.ipynb
│       ├── frozen_parsbert_gridsearch.ipynb
│       ├── fine_tuned_laya.ipynb
│       ├── fine_tuned_albert.ipynb
│       └── compare_and_export.ipynb
├── web/
│   ├── accounts/          # Accounts, API keys, dashboard, and account documentation
│   ├── config/            # Django settings and project routes
│   ├── core/              # Comment model, home page, and submission API
│   ├── services/
│   │   ├── comment_analysis.py
│   │   └── models/        # ML artifacts, reviewed lexicon, and calibration settings
│   ├── static/            # Styles, scripts, fonts, images, and vendor assets
│   ├── templates/         # Home page and account/dashboard templates
│   └── manage.py
├── LICENSE
├── README.md
└── requirements.txt
```

Dataset files and intermediate experiment outputs are excluded from Git. Dataset documentation is maintained in [data/README.md](data/README.md).

## API Usage

### Submit and Analyze a Comment

**Endpoint:** `POST /analyze_comment/`

Sign in and open **`/accounts/documentation`** to view and copy your API key. Send the key in the request body alongside the comment.

| Field | Type | Required | Description |
|---|---|---|---|
| `api_key` | String | Yes | API key belonging to the account that will own the comment |
| `text` | String | Yes | Non-empty comment text |
| `tag` | String | No | Tag used to group and filter comments; defaults to an empty string |
| `date` | String | No | Gregorian date in `YYYY-MM-DD` or `YYYY-MM-DD HH:MM` format; defaults to the current server date and time |

**Example request:**

```http
POST /analyze_comment/
Content-Type: application/json

{
  "api_key": "YOUR_API_KEY",
  "text": "کیفیت این محصول عالیه، خریدش رو پیشنهاد می‌کنم.",
  "tag": "product-feedback",
  "date": "2026-10-27 14:30"
}
```

**Example successful response - HTTP 200 (illustrative scores):**

```json
{
  "predictions": {
    "recommendation": {"label": "recommended", "recommended_probability": 0.94},
    "offensivity": {"label": "non_offensive", "offensive_probability": 0.08}
  },
  "moderation": {
    "action": "approve",
    "risk_level": "low_risk",
    "signals": {"lexicon": {"flagged": false, "matched_terms": []}}
  }
}
```

The API stores the original text, tag, date, and both ML probabilities under the account associated with the key. It returns predictions and moderation signals. Moderation actions and matched terms are not stored; dashboard counts use the stored ML probabilities and the 0.5 threshold. The home-page demo returns the same analysis structure without storing a comment.

### Error Responses

| HTTP status | Condition | `message` |
|---|---|---|
| `401` | Missing API key | `API key is required.` |
| `401` | Unknown API key | `Invalid API key.` |
| `400` | Missing, non-string, empty, or whitespace-only text | `Text is required.` |
| `400` | Text becomes empty after preprocessing | `Text contains no analyzable content.` |
| `400` | Unrecognized date format | `Invalid date format.` |

These validation responses use the following structure:

```json
{
  "status": "failed",
  "message": "Text is required."
}
```

## License

The project is licensed under the [MIT License](LICENSE). Third-party datasets, pretrained models, and bundled assets remain subject to their respective licenses and terms.
