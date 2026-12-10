from django.shortcuts import render
from django.http import JsonResponse
from services.comment_analysis import comment_analyzer
from accounts.models import User
from . import models
from rest_framework.decorators import api_view
from rest_framework.response import Response
from rest_framework import status
from datetime import datetime


def home(request):
	if request.method=="POST":
		text = request.POST.get("text", "").strip()
		if not text or comment_analyzer.preprocess_offensive(text) is None:
			return JsonResponse({"message": "لطفاً متنی قابل تحلیل وارد کنید."}, status=400)
		return JsonResponse(comment_analyzer.analyze(text))

	return render(request, "home.html")


@api_view(["POST"])
def analyze_comment(request):
	api_key = request.data.get("api_key")
	text = request.data.get("text")
	tag = request.data.get("tag", "")
	date_input = request.data.get("date", "").strip()
	comment_date = None

	if not api_key:
		return Response(
			{"status": "failed", "message": "API key is required."},
			status=status.HTTP_401_UNAUTHORIZED
		)

	try:
		user=User.objects.get(api_key=api_key)
	except User.DoesNotExist:
		return Response(
			{"status": "failed", "message": "Invalid API key."},
			status=status.HTTP_401_UNAUTHORIZED
		)

	if not isinstance(text, str) or not text.strip():
		return Response(
			{"status": "failed", "message": "Text is required."},
			status=status.HTTP_400_BAD_REQUEST
		)

	if date_input:
		for fmt in ("%Y-%m-%d %H:%M", "%Y-%m-%d"):
			try:
				comment_date = datetime.strptime(date_input, fmt)
				break
			except ValueError:
				pass

		if comment_date is None:
			return Response(
				{"status": "failed", "message": "Invalid date format."},
				status=400
			)

	if comment_analyzer.preprocess_offensive(text) is None:
		return Response(
			{"status": "failed", "message": "Text contains no analyzable content."},
			status=status.HTTP_400_BAD_REQUEST
		)

	result = comment_analyzer.analyze(text)
	predictions = result["predictions"]

	models.comment.objects.create(
		user=user,
		text=text,
		tag=tag,
		recommendation_percent=predictions["recommendation"]["recommended_probability"],
		offensivity_percent=predictions["offensivity"]["offensive_probability"],
		added_date=comment_date or datetime.now(),
	)

	return Response(result)
