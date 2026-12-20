# 가이드 (AW-02) · G1~G4

| 기능 | 화면 | 핵심 규칙 파일 |
|---|---|---|
| 가이드 첫 화면 | `index.html` → `catalog.html` | 가이드 탭을 누르면 입체 도감(G1)이 바로 열림. 홈에서 넘긴 품목(`?item=…`)도 그대로 넘김. 배출 방법(G3)·동네 규칙(G4)은 도감 위쪽 메뉴 |
| G1 입체 도감 (예전 G2 분리 연습 포함) | `catalog.html` · `catalog.js` | `catalog-logic.js` 분류 탭·분해 단계 순서, `scene-mesh.js` 실사 3D와 분해 동작(비우기·돌려 빼기·라벨 뜯기·찌그러뜨리기·펼치기) |
| G3 수거통과 배출 방법 | `disposal.html` · `disposal.js` | `bin-guide.js` 수거통·내놓는 날 → 주의점 |
| G4 공식 규칙과 기준일 | `rules.html` · `rules.js` | `regions.js` 기본 지역 읽기·규칙 보기, `rules-data.js` 지역 데이터 |

- 품목 데이터(`examples.js`)는 **시연용 예시**입니다. 부품마다 `action`(분해 동작), 내용물이 든 품목은 `fill`을 적습니다.
- 예전 `practice.html` 주소는 같은 품목의 도감(`catalog.html`)으로 넘어갑니다.
- 지역 데이터는 `seoul-data.js`에 서울 구청 공식 안내(2026-12-17 확인)를 옮겼습니다. 25개 구를 모두 채웠습니다. 종로·구로는 같은 동 안에서도 요일이 갈려 동 대신 요일 구역으로 고릅니다. 출처는 `../data-notes/seoul-sources.md`. 테스트용 가상 지역은 `rules-data.js`의 `SAMPLE_REGIONS`.
- 홈·설정과 주고받는 형식은 PRD [6.2 화면 간 전달 형식](../../../docs/PRD.md#62-화면-간-전달-형식-프로토타입)에 있습니다.
- `base.css`(디자인 가이드 토큰·공통 부품)와 `sprites.js`(로고·수거통 그림)는 지금은 가이드만 씁니다. 다른 화면과 같이 쓰기로 팀이 정하면 `proto/css/`, `proto/js/`로 옮깁니다.

## 실행

ES 모듈이라 파일을 더블클릭하면 열리지 않습니다. 저장소 맨 위 폴더에서 아래처럼 띄운 뒤 `http://localhost:5173/proto/screens/guide/`를 엽니다.

```bash
python3 -m http.server 5173
```

홈에서 들어오는 경우 예: `catalog.html?item=투명 페트병&part=label&from=home` (라벨 단계부터 재생). 분류 선반은 `catalog.html?tab=플라스틱`

## 테스트

```bash
cd proto/screens/guide && node --test 'tests/*.test.js'
```

## 화면

| 첫 화면(G1 선반) | G1 분해 | G3 | G4 |
|---|---|---|---|
| ![](screenshots/01-guide-first-screen.jpg) | ![](screenshots/03-g1-peel-from-home.jpg) | ![](screenshots/04-g3-from-home.jpg) | ![](screenshots/06-g4-home-region.jpg) |

## 변경 이력

담당: @haerang829 (G1~G4) · @castorpolluxx (지역 비교) · 규칙: [docs/버전관리.md](../../../docs/버전관리.md) · main에 합친 커밋에 `guide-v버전` 태그

| 버전 | 날짜 | PR | 내용 |
|---|---|---|---|
| v0.1 | 2026.12.18 | #6 · #9 · #10 · #11 | G1 입체 도감 · G2 분리 연습 · G3 배출 방법(가이드에 없는 품목은 간단 카드) · G4 지역 규칙, 지역 비교를 G4 하위 화면으로 통합, 아래 탭 통일 |
| v0.2 | 2026.12.20 | (PR 전) | G1·G2를 입체 도감 하나로 합침: 분류 탭 → 3D 선반 → 물건을 누르면 비우기·라벨 뜯기·찌그러뜨리기 등 분해 동작을 차례로 재생. 실사만 남기고 툰·분리 퀴즈 제거, G3 분리 순서 칸 제거. 가이드 탭을 누르면 입체 도감이 바로 열리고 G3·G4는 위쪽 메뉴로. 실감 보강: 단계마다 카메라가 부품으로 다가감, 기울여도 수평인 물 표면과 휘어지는 물줄기·물결, 라벨은 절취선부터 흰 뒷면을 보이며 말림, 페트병은 아코디언처럼 비틀려 접히고 캔은 위에서 눌림. 소주병 모양·유리 재질 다듬음, 비닐류는 상표 없는 과자 봉지 1개만 (리필 파우치 제외). 택배 테이프는 한쪽 끝부터 멈칫멈칫 뜯기고, 배달 용기는 속이 빈 그릇·투명 돔 뚜껑·바닥 양념 자국으로 다시 만듦. 수거함은 컵 모양 대신 뚜껑·바퀴·표지판 달린 분리수거함으로, 뚜껑이 열리고 물건이 쏙 들어간 뒤 닫힘 |
