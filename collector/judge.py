"""단계 판정 → stages 저장.

- 기준: 주별(한국 시간 월요일 시작) 언급 채널 수
- growth_rate = (이번 주 − 지난주) / max(지난주, 1)
- rising / hot / cooling / pending, 애매하면 needs_review = true
"""
