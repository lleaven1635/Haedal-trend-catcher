/**
 * 한국 시간(Asia/Seoul, UTC+9) 기준으로 YYYY-MM-DD 문자열을 반환합니다.
 * toISOString()은 UTC 기준이므로 한국 날짜와 불일치할 수 있는 문제를 방지합니다.
 */
export function getKoreaDateString(daysOffset: number = 0): string {
  const now = new Date();
  const kstTime = new Date(now.getTime() + 9 * 60 * 60 * 1000 + daysOffset * 24 * 60 * 60 * 1000);
  return kstTime.toISOString().slice(0, 10);
}

export function getDateRange(days: number): { from: string; to: string } {
  const to = getKoreaDateString(0);
  const from = getKoreaDateString(-days + 1);
  return { from, to };
}

