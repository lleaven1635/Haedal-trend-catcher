"""Supabase 클라이언트 (모든 모듈이 공용)

- .env의 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 사용
- service role 키는 RLS를 무시하고 쓰기까지 되므로 수집기·서버에서만 씀
"""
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
