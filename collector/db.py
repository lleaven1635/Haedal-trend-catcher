"""Supabase 클라이언트 (service role 키, .env에서 읽음). 다른 모듈이 공통으로 사용."""
import os

from dotenv import load_dotenv
from supabase import Client, create_client

load_dotenv()


def get_client() -> Client:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise RuntimeError(".env에 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY를 채워 주세요 (.env.example 참고)")
    return create_client(url, key)
