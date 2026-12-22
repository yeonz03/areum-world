// 탭 목록의 키보드 이동: 옮겨 갈 자리(0부터). 탭 이동 키가 아니면 null
export function tabAfterKey(key, at, count) {
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: count - 1 }[key];
  return to === undefined ? null : (to + count) % count;
}
