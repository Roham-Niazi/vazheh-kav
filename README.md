# VazhehKav | واژه‌کاو

**VazhehKav** analyzes Persian comments using natural language processing and machine learning, with a Django web application for trying the models, collecting comments through an API, and viewing comment statistics.

Each comment is evaluated independently for:

- **Purchase recommendation:** Whether the author recommends buying the product.
- **Offensive content:** Whether the comment contains offensive language.

The recommendation task uses the labels `recommended` and `not_recommended`. The interface displays these as positive and negative sentiment, while the model itself is trained to recognize purchase recommendations.

## 🎬 Demo

Watch VazhehKav in action:

https://github.com/user-attachments/assets/f1080d92-c675-45e9-bb48-f641c2a0e2eb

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

The offensive-detection notebook selects a **Logistic Regression** classifier with combined **word and character TF-IDF** features. Word features use 1–2 grams; character features use `char_wb` 3–5 grams. The selected configuration uses balanced class weights.

Before inference, the service normalizes Persian text with Hazm, removes punctuation and Persian digits, and tokenizes the result. It preserves known verb forms and lemmatizes other words. Each distinct emoji sequence is retained once per comment as an encoded token.

The vectorizer and classifier are stored together in `web/services/models/offensive_detection_pipeline.joblib`. The service applies text preprocessing before passing the comment to this pipeline.

The training notebook compares five classifiers and multiple feature configurations using five-fold cross-validation, selecting by macro-F1. See [the offensive-detection notebook](notebooks/offensive_detection.ipynb).

### Purchase Recommendation Detection

The web application uses a **fine-tuned Laya model** with the **`jhu-clsp/mmBERT-base`** encoder. Its classification question asks whether the customer recommends buying the product, with two possible labels: `recommended` and `not_recommended`.

This model receives the original comment with surrounding whitespace removed. It does not use the offensive model's Hazm preprocessing. The service reads the probability assigned to `recommended` from Laya's answer.

The checkpoint, tokenizer, question definition, and training report are stored in `web/services/models/recommendation_detection_laya/`.

The recommendation experiments compare four approaches:

| Approach | Method |
|---|---|
| TF-IDF | Word and character features with a selected LinearSVC, followed by sigmoid calibration |
| fastText | Supervised text classification with tuned training parameters |
| Frozen ParsBERT | Fixed ParsBERT embeddings with a selected SVC classifier |
| Fine-tuned Laya | Multilingual encoder fine-tuning with RLCD loss; used by the web application |

See the [recommendation notebooks](notebooks/recommendation%20detection) for preparation, training, comparison, and checkpoint export.

## Recorded Evaluation Results

The following results come from saved notebook outputs; they are not new evaluations performed for this README.

### Purchase Recommendation

The comparison notebook evaluates the saved models on **1,999 shared test comments**.

| Approach | Test accuracy | Test macro-F1 |
|---|---:|---:|
| Fine-tuned Laya | 92.20% | 0.9220 |
| TF-IDF + calibrated LinearSVC | 90.65% | 0.9065 |
| fastText | 90.05% | 0.9004 |
| Frozen ParsBERT + SVC | 89.59% | 0.8959 |

The three baseline approaches use five-fold training CV for configuration selection. Laya uses a single validation fold and an internal calibration subset. These test results are exploratory because the test set was inspected during development; the original Laya training-data hashes were not retained, so its original split identity cannot be verified against the current files.

Source: [model comparison notebook](notebooks/recommendation%20detection/compare_and_export.ipynb).

### Offensive Content

The selected model is evaluated on **2,709 reserved test comments**.

| Accuracy | Macro-F1 | Offensive recall |
|---:|---:|---:|
| 87.23% | 0.8631 | 79.73% |

The selected configuration achieves a training CV macro-F1 of **0.8581**. The notebook describes the test results as exploratory because the data was examined in earlier experiments.

Source: [offensive-detection notebook](notebooks/offensive_detection.ipynb).

## Technology Stack

| Area | Technologies |
|---|---|
| Backend and API | Python, Django, Django REST Framework |
| Storage | SQLite, Django ORM |
| Model inference and training | Scikit-learn, Joblib, Laya, PyTorch, Transformers, fastText |
| Persian text processing | Hazm, Emoji |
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
│       └── compare_and_export.ipynb
├── web/
│   ├── accounts/          # Accounts, API keys, dashboard, and account documentation
│   ├── config/            # Django settings and project routes
│   ├── core/              # Comment model, home page, and submission API
│   ├── services/
│   │   ├── comment_analysis.py
│   │   └── models/        # Offensive pipeline and Laya checkpoint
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

**Successful response — HTTP 200:**

```json
{
  "status": "ok",
  "message": "Comment created successfully."
}
```

The API stores the text and both prediction scores under the account associated with the key. Its response confirms creation; it does not include prediction scores. Stored comments contribute to the account's dashboard statistics.

### Error Responses

| HTTP status | Condition | `message` |
|---|---|---|
| `401` | Missing API key | `API key is required` |
| `401` | Unknown API key | `Invalid API key` |
| `400` | Missing, empty, or whitespace-only text | `Text is required` |
| `400` | Unrecognized date format | `Invalid date format` |

These validation responses use the following structure:

```json
{
  "status": "failed",
  "message": "Text is required"
}
```

## License

The project is licensed under the [MIT License](LICENSE). Third-party datasets, pretrained models, and bundled assets remain subject to their respective licenses and terms.
