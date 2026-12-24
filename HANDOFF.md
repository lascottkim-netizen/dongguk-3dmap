# 동국대 서울캠퍼스 3D 지도 인수인계

[서비스](https://lascottkim-netizen.github.io/dongguk-3dmap/) · [저장소](https://github.com/lascottkim-netizen/dongguk-3dmap) · [인계 기준 77186ce](https://github.com/lascottkim-netizen/dongguk-3dmap/commit/77186ce0685ed76139a84710215cfe63307c00e6) · [자료 출처와 가공 절차](README.md)

동국대학교 서울캠퍼스의 비공식 안내 지도다. 처음 방문한 사람이 건물을 외관으로 알아보고 언덕에서 어느 층으로 들어가야 하는지 파악하는 것이 목표다. 건물은 실제 특징을 살리면서 만화처럼 간결하게 표현한다.

## 다음 작업자에게

먼저 최신 main과 인계 기준 사이의 변경을 확인한다. 별도 요청이 없으면 건물 외관 개선부터 시작한다. 공식 캠퍼스맵 사진과 현재 지도를 같은 방향에서 비교해 차이가 큰 건물 2~3동을 고른다. 건물별로 지붕 윤곽, 창의 배열, 입구 캐노피, 외벽 재료 중 사진으로 확인되는 특징을 기록하고 모델에 반영한다. 경사지에서 입구가 뜨거나 묻히지 않는지 확인한다. 한양대 지도와 비교할 때는 같은 확대 수준에서 지형 판독성, 계단 구분, 모바일 조작성을 비교한다.

## 시작과 검증

Git 이력이 필요하므로 전체 저장소를 복제한다. 이미 복제했다면 작업 중인 변경을 보존하고 최신 origin/main에서 별도 브랜치를 만든다. 여러 작업자가 함께할 때는 브랜치 이름을 각각 다르게 정한다.

```sh
git clone https://github.com/lascottkim-netizen/dongguk-3dmap.git
cd dongguk-3dmap
git log --oneline 77186ce..origin/main
git switch -c upgrade/facades-01 origin/main
python3 -m venv ../dgu-map-venv
. ../dgu-map-venv/bin/activate
python3 -m pip install Pillow
node scripts/check_buildings.mjs
python3 scripts/repair_terrain_artifacts.py --check
python3 -m http.server 8765 --bind 127.0.0.1
```

Node.js와 Python 3이 필요하다. 브라우저에서 http://127.0.0.1:8765/ 를 연다. ZIP으로도 화면과 기본 검사를 확인할 수 있다. 지형 재생성에는 과거 커밋이 필요하다.

| 작업 | 먼저 볼 곳 |
| --- | --- |
| 지도와 모바일 메뉴 | `index.html`, `styles/app.css`, `js/main.js` |
| 건물 형태와 출입구 배치 | `js/buildings3d.js`, `js/facades.js`, `scripts/check_buildings.mjs` |
| 지면과 팔정도 조형물 | `js/landscape.js`, `js/paljeongdo.js` |
| 보행로와 지형 | `data/walk-review.json`, `terrain/`, `scripts/level_terrain.py` |

## 자료의 한계와 후속 작업

- **지형** — Mapzen Terrarium 기반이다. 5m 간격 등고선과 20m 강조선은 추정치다. 국토지리정보원·서울시·공개 DEM 후보는 캠퍼스 포함 범위, 원본 격자 간격, 표고 기준, 가공 및 재배포 조건을 확인한다. 제한된 네이버 타일 수집과 임의 고도 입력은 금지한다. 새 자료가 없다면 현재 자료의 한계를 기록한다.
- **지형 교체 시** — 현재 `scripts/level_terrain.py`는 Git의 `b2e1744`에서 원본을 읽는다. 새 원본을 쓸 때는 이 기준도 바꾼다. NumPy, Pillow, contourpy 1.3.0이 필요하다. 타일과 등고선을 함께 갱신하고 광장 안쪽의 최소·최대 고도와 경계 밖 경사 단면을 전후 비교한다. 수선 검사만 할 때는 반드시 `--check`를 붙인다.
- **위치** — 대운동장 동쪽 조소실습장의 위치와 형태는 입학처 안내도 기반 도식이다. 두 지하주차장은 구역과 진입 방향까지 안내한다. 차량 진입점과 미확인 건물 출입구는 좌표 근거를 확보한 뒤 추가한다. 건물 높이의 실측값, 층수 환산값, 도식값을 구분한다.
- **보행로** — 갈색이나 급경사만으로 계단을 판정하지 않는다. OSM 계단과 현장 사진을 대조하고 헐떡고개 경사로와 금강계단을 구별한다. 학교 자료 대조 결과와 경로 계산은 별도다. 출처와 이용 조건은 README와 지도 내 표기에 유지한다.

## 넘기기 전 확인

- [ ] PC와 모바일에서 첫 화면 3D, 2D 복귀, 오른쪽 나침반, 지형 모드 전환을 확인한다. 확대·이동·회전 중 주변 건물 깜빡임을 확인한다.
- [ ] 팔정도·만해광장·대운동장의 평탄면과 주변 비탈이 자연스럽게 이어지는지 본다. 34번 팔정도에서 부처님상과 보현보살 코끼리상이 각각 보이고 이름표가 겹치지 않는지 확인한다.
- [ ] 건물 검색, 이름표, 입구, 도보 경로, 주차 안내를 확인한다. 계단이 철도처럼 보이지 않는지 살핀다.
- [ ] 같은 시점의 수정 전후 화면, 참고 자료 링크, 검사 결과와 미검증 항목을 남긴다. main에 직접 반영하지 않고 별도 브랜치에서 PR을 연다. GitHub 쓰기 권한이 없으면 변경 파일과 경로를 보존한 ZIP 또는 패치를 돌려준다.

## 인계 회신 양식

- 브랜치와 기준 커밋, 최종 커밋, PR 주소
- 수정한 장소와 파일, 수정 전후 화면
- 참고한 자료와 추정으로 남긴 부분
- 실행한 검사와 결과, 확인하지 못한 기기나 기능
- 다음 작업자가 먼저 확인할 사항
