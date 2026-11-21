"""하루 1회 수집 파이프라인 진입점.

순서: youtube(검색·상세 조회·저장) → extract(이름 추출·동의어 대조) → judge(단계 판정) → describe(설명 초안)
실행: python -m collector.main
"""
