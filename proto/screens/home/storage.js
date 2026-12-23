// 저장소를 막아 둔 브라우저에서도 화면은 열리게, 이 화면이 떠 있는 동안만 쓰는 임시 저장소로 바꾼다 (홈·배출 현황·설정). 다른 스크립트보다 먼저 불러온다
['localStorage', 'sessionStorage'].forEach(function (name) {
  try { window[name].getItem('aw'); } catch (e) {
    var m = new Map();
    Object.defineProperty(window, name, { configurable: true, value: {
      getItem: function (k) { return m.has(String(k)) ? m.get(String(k)) : null; }, setItem: function (k, v) { m.set(String(k), String(v)); },
      removeItem: function (k) { m.delete(String(k)); }, clear: function () { m.clear(); },
      key: function (i) { return Array.from(m.keys())[i] || null; }, get length() { return m.size; },
    } });
  }
});
