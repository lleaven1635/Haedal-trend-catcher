"""Gemini 호출 공통 함수 (B 담당). extract.py, describe.py가 사용.

환경 변수: LLM_API_KEY (필수), LLM_MODEL (선택, 기본값 아래)
"""
import json
import os
import time

import requests
from dotenv import load_dotenv

load_dotenv()

URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
DEFAULT_MODEL = "gemini-3.5-flash"
RETRY_STATUS = (429, 500, 503)


def generate_json(prompt: str, schema: dict, retries: int = 4) -> dict:
    """프롬프트를 보내고 schema 모양의 JSON을 받아 dict로 돌려줌. 한도 초과(429)·일시 오류는 기다렸다 재시도."""
    key = os.environ.get("LLM_API_KEY")
    if not key:
        raise RuntimeError(".env에 LLM_API_KEY를 채워 주세요")
    model = os.environ.get("LLM_MODEL") or DEFAULT_MODEL  # 빈 값이어도 기본값
    body = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "responseSchema": schema,
            "temperature": 0,
        },
    }
    for attempt in range(retries):
        try:
            res = requests.post(URL.format(model=model), headers={"x-goog-api-key": key}, json=body, timeout=120)
        except (requests.Timeout, requests.ConnectionError):
            if attempt < retries - 1:
                time.sleep(10 * (attempt + 1))
                continue
            raise
        if res.status_code in RETRY_STATUS and attempt < retries - 1:
            time.sleep(10 * (attempt + 1))
            continue
        if not res.ok:
            raise RuntimeError(f"Gemini 오류 {res.status_code}: {res.text[:300]}")
        parts = res.json()["candidates"][0]["content"]["parts"]
        return json.loads("".join(p.get("text", "") for p in parts))
    raise RuntimeError("Gemini 재시도 횟수 초과")
