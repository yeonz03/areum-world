# 아름다운 세상

**시각화웹개발 수업 · 5조 공동 프로젝트**

아름다운 세상은 사진으로 쓰레기 종류를 판별하고, 지자체 공공데이터로 동네별 배출 일정과 방법을 안내하는 모바일 웹 서비스입니다.

[공통 PRD](./docs/PRD.md) · [기능 및 정책](./docs/PRD.md#4-기능-및-정책) · [QA 리스트](./docs/PRD.md#8-qa-리스트) · [팀 피그마][figma] · [디자인 가이드](./docs/design-guide.html) · [작업 일정][plan]

## 바로 써 보기

**https://areum-world.vercel.app** 　휴대폰 브라우저에서 여는 것을 권합니다. 로그인 없이 바로 쓸 수 있습니다.

1. 별명을 적고 우리 동네를 고릅니다. 처음 소개는 주소 끝에 [`?intro`](https://areum-world.vercel.app/proto/screens/home/?intro)를 붙이면 다시 볼 수 있습니다.
2. 버릴 물건을 찍거나 이름으로 찾으면 어느 통에 어떻게 버릴지 알려 줍니다.
3. [맞아요]·[틀려요]로 판별 결과를 확인하고 [배출 완료]를 누르면 기록이 쌓이고 우리 동네가 자랍니다.

## 주요 화면

<table>
<tr>
<th width="209">시작 화면</th>
<th width="209">홈</th>
<th width="209">사진 판별</th>
<th width="209">배출 현황</th>
</tr>
<tr>
<td width="209" align="center"><img src="./docs/screens/splash.png" width="182" alt="초록 지구 위에 앱 이름이 적힌 시작 화면"></td>
<td width="209" align="center"><img src="./docs/screens/home.png" width="182" alt="오늘의 배출 시간과 사진으로 판별하기 버튼이 있는 홈 화면"></td>
<td width="209" align="center"><img src="./docs/screens/result.png" width="182" alt="사진 속 물건 네 개에 번호를 붙이고 버릴 통을 알려 주는 판별 결과 화면"></td>
<td width="209" align="center"><img src="./docs/screens/stats.png" width="182" alt="분류별 배출 막대그래프와 많이 버린 품목 순위가 있는 배출 현황 화면"></td>
</tr>
<tr>
<td align="center" nowrap>작은 지구 마스코트</td>
<td align="center" nowrap>오늘 배출 시간 안내</td>
<td align="center" nowrap>여러 물건을 한 번에</td>
<td align="center" nowrap>모두의 배출 기록</td>
</tr>
<tr>
<th width="209">입체 도감</th>
<th width="209">배출 방법</th>
<th width="209">우리 동네 규칙</th>
<th width="209">우리 동네</th>
</tr>
<tr>
<td width="209" align="center"><img src="./docs/screens/catalog.png" width="182" alt="돌려 볼 수 있는 입체 물건이 있는 가이드 화면"></td>
<td width="209" align="center"><img src="./docs/screens/disposal.png" width="182" alt="투명 페트병의 몸통과 뚜껑을 어디에 버리는지 알려 주는 화면"></td>
<td width="209" align="center"><img src="./docs/screens/rules.png" width="182" alt="강서구의 일주일 배출 요일표가 있는 화면"></td>
<td width="209" align="center"><img src="./docs/screens/town.png" width="182" alt="3D 동네 지도에 나무와 수거함이 보이는 우리 동네 화면"></td>
</tr>
<tr>
<td align="center" nowrap>돌려 보는 3D 물건</td>
<td align="center" nowrap>부품별로 버릴 곳</td>
<td align="center" nowrap>동네별 배출 요일</td>
<td align="center" nowrap>버릴수록 자라는 동네</td>
</tr>
</table>

2026년 12월 23일에 배포된 앱을 찍은 화면입니다. 홈의 최근 배출기록과 우리 동네의 나무는 예시 기록으로 채웠습니다.

## 서비스 구조

| 구성 | 사용한 것 | 하는 일 |
|---|---|---|
| 홈·가이드·설정 | HTML·CSS·JavaScript (빌드 없음) | 사진·이름 판별, 배출 일정, 배출 방법, 내 정보 |
| 우리 동네 | React·Three.js·MapLibre (Vite 빌드) | 수거함 지도, 자라는 마을, 배출도감 |
| 사진 판별 서버 | Vercel 서버 함수 · Python (`api/home/detect.py`) | 사진을 Google Gemini에 보내 물건·재질·위치를 받음. 찍은 사진 전체는 저장하지 않음 |
| 배출 기록 서버 | Vercel 서버 함수 · Node.js (`api/records.js`) | 배출 기록 저장·되돌리기·집계 |
| 별명 서버 | Vercel 서버 함수 · Node.js (`api/profile.js`) | 별명 등록·지우기, 겹치는 별명 막기 |
| 데이터베이스 | Neon PostgreSQL | 배출 기록과 별명 보관 |

사진 판별은 `gemini-3.5-flash-lite`를 먼저 쓰고, 붐비거나 늦으면 `gemini-3.1-flash-lite`, `gemini-3.5-flash` 순서로 넘어갑니다.

### 데이터가 저장되는 곳

| 데이터 | 이 기기(브라우저) | 데이터베이스 |
|---|:---:|:---:|
| 별명 | ○ | ○ |
| 배출 알림, 건물 규칙 | ○ | – |
| 우리 동네 | ○ | 배출 기록과 함께 |
| 배출 기록(품목 이름·분류, 시각), 맞아요·틀려요, 고치기 전 AI 판별 | 배출 기록만 | ○ |
| 무작위 기기 번호 | ○ | ○ |
| 찍은 사진 | 탭을 닫을 때까지 | – |

- **사용자 구분**　로그인이 없어서 브라우저마다 만든 무작위 번호(`aw.device`)로 구분합니다. 기기나 브라우저를 바꾸면 새 사용자로 시작하고, 별명과 기록은 옮겨지지 않습니다.
- **별명**　한 별명은 한 기기만 쓸 수 있습니다. 띄어쓰기나 대소문자만 다르면 같은 별명으로 봅니다. 로그인이 없어 본인인지 확인할 수 없으므로, 새 기기에서는 전에 쓰던 별명도 쓸 수 없습니다.
- **인터넷이 끊겼을 때**　못 보낸 기록은 기기에 적어 두었다가(`aw.outbox`) 다시 연결되거나 앱을 열 때 보냅니다.
- **지우기**　설정의 [내 정보는 이렇게 다뤄요] → [이 기기의 데이터 지우기]를 누르면 기기와 데이터베이스의 기록·별명을 함께 지웁니다. 지운 별명은 다시 쓸 수 있습니다.

`records` 표는 버린 물건 하나가 한 줄입니다: `device`(기기 번호) · `rec_id`(배출 건) · `idx`(건 안의 순서) · `at`(시각) · `region`(동네) · `name` · `cat` · `bin`(품목·분류·버린 통) · `rate`(맞아요 `good`, 틀려요 `fixed`) · `guess` · `guess_bin`(틀려요일 때 AI가 처음 판별한 품목과 버리는 곳. AI가 무엇을 헷갈리는지 모아 개선에 쓴다) · `photo`(틀려요일 때 그 물건만 자른 JPEG의 `data:` 주소. 라벨링용이며 공개 집계에는 나오지 않고, 설정에서 '사진 수집 동의'를 켠 사람의 것만 있다). `profiles` 표는 기기 하나가 한 줄입니다: `device` · `name`(별명) · `name_key`(겹치는지 보는 값) · `updated`. 두 표는 `device`로 이어지고, 서버가 처음 실행될 때 저절로 만들어집니다.

## 내 컴퓨터에서 실행하기

```bash
git clone https://github.com/yeonz03/areum-world.git
cd areum-world
python3 proto/screens/home/server.py
# http://localhost:5174/proto/screens/home/
```

- 사진 판별을 쓰려면 저장소 폴더에 `.env`를 만들고 `GEMINI_API_KEY=발급받은 키`를 적습니다. 키가 없으면 '시연용 예시' 결과가 나옵니다.
- 이 서버에는 데이터베이스가 없어서 배출 기록과 별명이 기기에만 저장되고, 겹치는 별명도 확인하지 않습니다. 직접 배포할 때는 Vercel 환경 변수에 `GEMINI_API_KEY`와 `DATABASE_URL`(Neon)을 넣습니다.
- 테스트: `npm run test:api`, `cd proto/screens/home && node --test 'tests/*.test.js'` (가이드·설정도 같은 방법). 우리 동네는 `proto/screens/town`에서 `npm install && npm test`

## 작업 시작 프롬프트

[폴더 구조](#최종-폴더-구조)에서 담당 화면을 확인한 뒤, 아래 프롬프트를 복사해 첫 줄의 두 항목만 바꿔 주세요.

예시　`[담당 화면]` → `홈` · `[기능 ID와 작업 내용]` → `H1 사진으로 품목 판별`

```text
아름다운 세상 프로젝트에서 [담당 화면]의 [기능 ID와 작업 내용]을 구현해 줘.
https://github.com/yeonz03/areum-world 저장소에서 아래 순서로 진행해 줘.

1. README.md의 폴더 구조와 작업 규칙, docs/PRD.md의 해당 기능을 먼저 확인해 줘.
2. 최신 main에서 작업 전용 브랜치를 새로 만들고, 그 브랜치에서만 작업해 줘.
3. docs/design-guide.html을 열어 색상, 글꼴, 버튼과 아이콘 규칙을 적용해 줘.
4. 화면 전용 파일은 proto/screens/ 아래 담당 폴더에 두고,
   공용 이미지, 스타일, 스크립트는 각각 proto/img/, proto/css/, proto/js/를 사용해 줘.
5. PRD를 수정하면 main보다 버전을 올리고 기본 정보의 갱신일과 갱신자를 바꿔 줘.
   변경 이력 맨 아래에 새 버전, 날짜, 내 GitHub 아이디(@아이디), 변경 내용을 한 줄로 남겨 줘.
   기존 이력은 보존하고, 기능이나 정책이 바뀌면 QA 리스트도 함께 수정해 줘.
6. PRD의 QA 리스트로 동작을 확인해 줘. 이번 변경만 커밋하고 작업 브랜치에 푸시해 줘.
7. 반드시 main을 대상으로 Pull Request(PR)를 열어 줘.
   PR에 변경 내용, 확인 방법과 결과를 적고 화면이 바뀌면 캡처를 첨부해 줘.

[중요] main에 직접 푸시하거나 병합하지 마. 자동 병합도 켜지 마.
PR을 열린 상태로 두고 PR 링크를 알려 준 뒤 작업을 마쳐 줘.
```

## 공동 작업 규칙

> **중요**　모든 작업은 새 브랜치에서 진행하고 반드시 PR을 엽니다. `main`에 직접 푸시하거나 병합하지 않습니다.

1. **작업 시작**　최신 `main`에서 작업 단위로 브랜치를 만듭니다. 새 기능은 `feat/화면-기능`, 오류 수정은 `fix/화면-내용`으로 이름을 짓습니다.
2. **파일 수정**　담당 화면 폴더에서 작업합니다. 공통 메뉴, 스타일, 데이터 형식이나 다른 팀원의 파일을 바꿀 때는 먼저 팀에 공유합니다.
3. **커밋 전 확인**　[QA 리스트](./docs/PRD.md#8-qa-리스트)에서 담당 기능을 확인하고, 이번에 수정한 파일만 커밋합니다. `.env`, API 키, 개인정보가 담긴 사진은 올리지 않습니다.
4. **병합 요청**　작업 브랜치를 푸시하고 [PR을 엽니다](https://github.com/yeonz03/areum-world/compare). 대상은 `main`, 비교할 브랜치는 내 작업 브랜치입니다. 변경 내용과 확인 방법을 적고, 화면을 바꿨다면 캡처를 첨부합니다.

### PRD 수정 규칙

**[공통 PRD](./docs/PRD.md)를 한 줄이라도 수정하면 PR마다 버전을 한 번 올립니다.** 문서를 바꾸지 않은 PR은 버전을 올릴 필요가 없습니다.

1. **기본 정보**에서 최신 `main`보다 버전을 높이고(`v0.2` → `v0.3`), 갱신일과 갱신자를 적습니다. 최초 작성자와 작성일은 유지합니다.
2. **[변경 이력](./docs/PRD.md#변경-이력)** 맨 아래에 한 줄을 추가합니다. 갱신자는 PR을 올린 본인의 GitHub 아이디로 적고, 무엇을 어떻게 바꿨는지 남깁니다.
3. **PR 검사**에서 `prd-version`이 통과했는지 확인합니다. 같은 PR을 보완할 때는 새로 추가한 줄만 갱신합니다. 기존 이력은 수정하거나 지우지 않습니다.

변경 이력 작성 예시

```text
| v0.3 | 2026.12.15 | @yeonz03 | H1 사진 판별 실패 시 품목 검색으로 이동하는 동작과 QA 추가 |
```

> **이전 내용으로 복구할 때**　[PRD 기록](https://github.com/yeonz03/areum-world/commits/main/docs/PRD.md)에서 원하는 버전의 파일을 확인합니다. 최신 `main`에서 새 브랜치를 만들고 필요한 내용만 복원합니다. 기존 이력을 남긴 채 버전을 올리고, 복원한 버전과 이유를 적어 PR을 엽니다.

### 화면 버전 규칙

**화면 폴더(`proto/screens/<화면>/`)를 고친 PR은 그 화면 README의 `변경 이력` 표에 새 버전 한 줄을 더하고, PR 제목 앞에 `[가이드 v0.2]`처럼 화면과 버전을 씁니다.** 담당자·태그·자동 검사는 [docs/버전관리.md](./docs/버전관리.md)에 있습니다.

## 최종 폴더 구조

```text
areum-world/
├── proto/
│   ├── screens/
│   │   ├── home/          # 홈
│   │   ├── guide/         # 가이드
│   │   ├── town/          # 우리 동네
│   │   └── settings/      # 설정
│   ├── img/               # 공용 이미지와 아이콘
│   ├── css/               # 공통 스타일
│   └── js/                # 공통 스크립트
├── docs/
│   ├── PRD.md             # 공통 PRD
│   ├── design-guide.html  # 디자인 가이드
│   └── screens/           # README에 넣은 화면 그림
├── .github/
│   ├── workflows/prd-version.yml  # PR 검사 실행
│   └── scripts/check_prd.py       # PRD 버전과 변경 이력 확인
├── favicon.ico            # 브라우저 탭 아이콘 (지구)
├── .gitignore
└── README.md
```

## 화면별 작업 경로

[proto/](./proto/)에는 시제품을, [docs/](./docs/)에는 공통 PRD와 디자인 가이드를 보관합니다. 화면별 HTML과 해당 화면에서만 쓰는 파일은 아래 담당 폴더에 넣습니다.

| 화면 | 작업 폴더 | 브랜치 예시 | 기능 명세 |
|---|---|---|---|
| 홈 | [`proto/screens/home/`](./proto/screens/home/) | `feat/home-camera` | [H1~H7](./docs/PRD.md#41-홈--7개) |
| 가이드 | [`proto/screens/guide/`](./proto/screens/guide/) | `feat/guide-catalog` | [G1~G4](./docs/PRD.md#42-가이드--4개) |
| 우리 동네 | [`proto/screens/town/`](./proto/screens/town/) | `feat/town-map` | [T1~T4](./docs/PRD.md#43-우리-동네게임--4개) |
| 설정 | [`proto/screens/settings/`](./proto/screens/settings/) | `feat/settings-region` | [S1~S4](./docs/PRD.md#44-설정--4개) |

## 공용 파일과 문서

| 폴더 | 용도 |
|---|---|
| [proto/img/](./proto/img/) | 공용 이미지와 아이콘 |
| [proto/css/](./proto/css/) | 색상, 글꼴, 버튼 등 공통 스타일 |
| [proto/js/](./proto/js/) | 메뉴 이동 등 여러 화면에서 함께 쓰는 JavaScript |
| [docs/](./docs/) | [공통 PRD](./docs/PRD.md)와 [디자인 가이드](./docs/design-guide.html) |

기능이 바뀌면 같은 PR에서 [기능 및 정책](./docs/PRD.md#4-기능-및-정책)과 [QA 리스트](./docs/PRD.md#8-qa-리스트)를 함께 수정합니다.

<details>
<summary>처음 작업하는 팀원을 위한 Git 명령어 · 홈 화면 예시</summary>

처음 한 번만 저장소를 내려받습니다. 이미 내려받았다면 저장소 폴더에서 다음 단계로 넘어갑니다.

```bash
git clone https://github.com/yeonz03/areum-world.git
cd areum-world
```

**작업 전**에 아래 예시의 브랜치 이름을 본인 작업에 맞게 바꿉니다.

```bash
git switch main
git pull --ff-only origin main
git switch -c feat/home-camera
```

**작업 후**에는 본인 작업 폴더를 지정하고 커밋할 파일 목록을 확인합니다.

```bash
git add -- proto/screens/home/
git diff --cached --stat
```

목록에 이번 작업 파일만 있다면 커밋하고 푸시합니다.

```bash
git commit -m "[홈] 사진 판별 화면 추가"
git push -u origin HEAD
```

GitHub에서 **Compare & pull request**를 누르고, `base: main`과 `compare: feat/home-camera`를 확인한 뒤 **Create pull request**를 누릅니다. **PR을 열어 둔 채 링크를 공유하고, 병합은 진행하지 않습니다.**

</details>

[figma]: https://www.figma.com/design/ZBGGmAjF2Zm7IZCGisMgO5/아름다운세상_회의?node-id=7-212
[plan]: https://docs.google.com/spreadsheets/d/1-mV5NrH5fzsXRiab32BsZFbvaN2RWxtjRw2e9Udg_-0/edit?gid=20261223#gid=20261223
