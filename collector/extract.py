"""LLM으로 영상 제목·태그에서 음식·노래 이름 추출 → items(후보) + item_videos 저장.

- items.name, aliases.alias와 대조해 같은 것이면 기존 항목에 연결
- 새 이름은 status='candidate'
- 제목에 "광고", "협찬", "유료광고" 포함 시 제외
"""
