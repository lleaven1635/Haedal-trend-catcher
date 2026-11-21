"""YouTube 영상 검색(search.list)·상세 조회(videos.list) → videos 테이블 upsert.

- 검색: type=video, regionCode=KR, relevanceLanguage=ko, publishedAfter=최근 14일, order=viewCount, maxResults=50
- 음악: videos.list chart=mostPopular, videoCategoryId=10
- 처음 한 번은 publishedBefore로 최근 8주 채우기
"""
