import joblib
import hazm
import emoji
import string
import re
import json
import laya
import math
import numpy as np
import torch
from scipy.special import softmax
from laya.train import items_from_rows, calibration_records
from pathlib import Path


def emoji_token(value):
    # Letters-only encoding preserves full Unicode emoji sequences through cleanup.
    encoded = [
        "".join(chr(ord("a") + int(digit, 16)) for digit in format(ord(char), "x"))
        for char in value
    ]
    return "emojitoken" + "z".join(encoded)


class CommentAnalyzer:
	def __init__(self):
		self.normalizer=hazm.Normalizer()
		self.word_tokenizer=hazm.WordTokenizer()
		self.lemmatizer=hazm.Lemmatizer()

		BASE_DIR = Path(__file__).resolve().parent

		self.offensive_detection_pipeline=joblib.load(
			BASE_DIR / "models" / "offensive_detection_pipeline.joblib"
		)

		recommendation_dir = BASE_DIR / "models" / "recommendation_detection_laya"
		with (recommendation_dir / "questions.json").open(encoding="utf-8") as questions_file:
			self.recommendation_questions = json.load(questions_file)
		if len(self.recommendation_questions) != 1:
			raise ValueError("Expected one recommendation question in the Laya checkpoint.")
		self.recommendation_question_id = next(iter(self.recommendation_questions))
		with (recommendation_dir / "temperature_scaling.json").open(encoding="utf-8") as scaling_file:
			scaling = json.load(scaling_file)
		self.recommendation_temperature = float(scaling["temperature"])
		if scaling["method"] != "temperature_scaling_raw_logits" or not (
			math.isfinite(self.recommendation_temperature) and self.recommendation_temperature > 0
		):
			raise ValueError("Invalid recommendation temperature scaling configuration.")
		self.recommendation_classes = scaling["class_order"]
		question = self.recommendation_questions[self.recommendation_question_id]
		if (self.recommendation_classes != list(question["criteria"])
			or set(self.recommendation_classes) != {"not_recommended", "recommended"}):
			raise ValueError("Temperature scaling class order does not match the checkpoint.")
		self.recommendation_agent = laya.load(str(recommendation_dir))
		with (recommendation_dir / "train_report.json").open(encoding="utf-8") as report_file:
			training = json.load(report_file)["training"]
		self.recommendation_max_len = training["max_len"] or self.recommendation_agent.cfg["max_len"]
		self.recommendation_head_max_len = training["head_max_len"] or self.recommendation_agent.cfg["head_max_len"]


	def remove_chars(self, text, chars):
		for char in chars: text=text.replace(char, " ")
		return text

	def preprocess_offensive(self, text):
		if not isinstance(text, str):
			return None
		# Drop whitespace-delimited mentions and @URL tokens.
		text = re.sub(r"(?<!\S)@\S+", " ", text)
		protected_tokens = {}

		def protect_emoji(value, data):
			token = emoji_token(value)
			protected_tokens[token] = value
			return " " + token + " "

		# Protect every emoji, including repeats, until text cleanup is complete.
		text = emoji.replace_emoji(text.lower(), replace=protect_emoji)
		text = self.remove_chars(text, string.punctuation + '؟،')
		text = self.normalizer.normalize(text).replace('آ', 'ا')
		text = self.remove_chars(text, '۰۱۲۳۴۵۶۷۸۹')
		tokens = [
			token if token in protected_tokens or token in self.lemmatizer.verbs
			else self.lemmatizer.lemmatize(token).split("#")[0]
			for token in self.word_tokenizer.tokenize(text)
		]
		# Restore exact tokens so a short emoji cannot corrupt a longer sequence.
		processed = " ".join(protected_tokens.get(token, token) for token in tokens)
		return processed.strip() or None

	def predict_recommendation(self, comment):
		if not isinstance(comment, str) or not comment.strip():
			raise ValueError("Recommendation text must be a non-empty string.")
		agent = self.recommendation_agent
		# The training helper requires a target to build an item. This placeholder
		# is never used to compute logits or probabilities during inference.
		rows = [{
			"state": comment.strip(),
			"questions": self.recommendation_questions,
			"expected": {self.recommendation_question_id: self.recommendation_classes[0]},
		}]
		items, skipped = items_from_rows(
			agent.tok, rows, self.recommendation_max_len, self.recommendation_head_max_len,
		)
		if skipped or len(items) != 1:
			raise ValueError(f"Cannot prepare recommendation input: {skipped}")
		# Match compare_and_export: FP32 raw logits, with temperature applied once
		# outside Laya so its native temperature clamp does not affect calibration.
		with torch.inference_mode():
			records = calibration_records(
				agent.model, agent.tok, items, agent.device,
				self.recommendation_max_len, self.recommendation_head_max_len,
				batch_size=4, parallel=agent.cfg.get("option_layout", "sequential") == "parallel",
			)
		logits = np.asarray(records[0][1], dtype=np.float64)
		if logits.shape != (len(self.recommendation_classes),) or not np.isfinite(logits).all():
			raise ValueError("Invalid recommendation logits.")
		probabilities = softmax(logits / self.recommendation_temperature)
		return float(probabilities[self.recommendation_classes.index("recommended")])

	def predict(self, comment):
		positive_idx = list(self.offensive_detection_pipeline.classes_).index(1)

		offensive_comment=self.preprocess_offensive(comment)
		offensive_result=self.offensive_detection_pipeline.predict_proba([offensive_comment])[0, positive_idx]
		recommendation_result = self.predict_recommendation(comment)

		return {
			"recommendation_percent": recommendation_result,
			"offensivity_percent": offensive_result
		}


comment_analyzer=CommentAnalyzer()
