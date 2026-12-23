# 한 문장씩

> 오늘도 한 문장씩, 영어와 가까워지기.

한국어 문장을 보고 영어를 스스로 떠올려 소리 내어 말하는 연습 앱입니다.
앱 안에 AI 기능이 없고, 설치할 패키지도 없습니다. 문장은 `data/`에서, 음성은 `audio/`에 미리 만들어 둔 파일에서만 가져옵니다.

웹에서 쓰기: https://okayasme.github.io/one-sentence-a-day/

## 실행

```bash
node tools/serve.mjs
```

브라우저에서 http://localhost:4321 을 엽니다. (Node.js 20 이상)

## 문장 추가·수정

`data/sentences/<카테고리>.json`에서 한 줄이 한 문장입니다.

| 항목 | 뜻 |
|---|---|
| `id` | `카테고리-번호`. 학습 기록이 이 값에 연결되므로 한 번 정하면 바꾸지 않습니다 |
| `level` | 난이도 1~5 |
| `ko` / `en` | 한국어 문장 / 영어 모범 답안 |
| `alt` | 함께 보여 줄 다른 자연스러운 표현 |
| `audio` | 음성 파일 경로. 없으면 `null` |
| `reviewed` | 교육 전문가 검수를 마쳤으면 `true` |

수정한 뒤 형식과 중복을 검사합니다.

```bash
node tools/check-content.mjs
```

## 음성 추가

### 일레븐랩스로 만들기

프로젝트 폴더의 `.env.local`에 키를 넣습니다. 이 파일은 GitHub에 올라가지 않습니다.

```
ELEVENLABS_API_KEY=
```

```bash
node tools/make-audio.mjs                    # 만들 개수와 글자 수만 확인 (과금 없음)
node tools/make-audio.mjs --make --limit 3   # 3개만 시험
node tools/make-audio.mjs --make             # 검수 완료(reviewed: true) 문장 모두
```

검수 전 문장까지 만들려면 `--all`을 붙입니다. 이미 만든 음성은 건너뛰고, 영어 문장이나 목소리가 바뀐 것만 다시 만듭니다.

`--level 4`는 Level 4까지만 만들고, `--max-credits 25000`은 그 크레딧을 넘기 전에 멈춥니다.

목소리는 `audio/voices.json`에 있습니다. 문장마다 목소리가 돌아가며 바뀌고, 10명이면 1,000문장을 100개씩 나눠 맡습니다.
한 명의 `id`를 바꾸면 그 목소리의 문장만 다시 만들어집니다. 목소리 수를 바꾸면 대부분을 다시 만들어야 하니 주의하세요.

### 직접 녹음한 파일 쓰기

녹음 파일을 `audio/daily-001.mp3`처럼 문장 ID로 저장하고 실행합니다. (mp3, m4a, wav)

```bash
node tools/sync-audio.mjs
```

## 복습 주기

| 선택 | 다음 복습 |
|---|---|
| 다시 연습할게요 | 당일 (이번 묶음 끝에도 다시 나옴) |
| 조금 어려웠어요 | 1일 후 |
| 잘 기억했어요 | 처음이면 7일 후. 어려웠던 문장은 3일 → 7일 → 14일로 늘어남 |

14일 주기에 도달하면 '충분히 익힘'이 됩니다. 규칙은 `src/srs.js`에 있습니다.

## 구조

- `src/srs.js` 복습 주기, `src/session.js` 학습 순서, `src/store.js` 학습 기록
- `src/views/` 화면, `styles/app.css` 디자인 값과 스타일
- `sw.js` 오프라인 사용 (파일을 추가하면 목록에도 추가)

학습 기록은 콘텐츠와 분리되어 브라우저에 저장됩니다. 클라우드 동기화를 붙일 때는
`store.js`의 `localAdapter`와 같은 형태(`load`, `save`)의 어댑터를 만들면 됩니다.

`main`에 push하면 GitHub Pages로 웹에도 반영됩니다.

## 테스트

```bash
node --test 'test/*.test.js'
```

## 로그인과 동기화 (수파베이스)

- 로그인하지 않아도 모든 기능을 쓸 수 있습니다. 기록은 기기에 먼저 저장되고, 로그인하면 `learning_state` 표와 합쳐집니다.
- `src/config.js`에는 공개해도 되는 주소와 publishable 키만 둡니다. **secret 키와 데이터베이스 비밀번호는 이 저장소에 넣지 않습니다.**
- 저장 구조와 접근 규칙: `supabase/schema.sql`. 누구나 문장을 읽을 수 있고, 학습 기록은 본인만 읽고 쓸 수 있습니다.
- 앱은 `data/`의 문장을 씁니다. `sentences` 표는 나중에 만들 모바일 앱 등을 위한 사본이라, 문장을 고치면 `node tools/seed-sql.mjs`가 출력하는 SQL을 SQL Editor에서 실행해 맞춥니다.
- 기본 메일 기능은 수파베이스 조직 구성원의 이메일로만, 한 시간에 2통까지 보냅니다. 다른 사람도 로그인하게 하려면 SMTP를 연결하거나 구글 로그인을 추가합니다.

## 안드로이드 앱 (`app/`)

웹 앱을 그대로 담은 [Capacitor 8](https://capacitorjs.com) 앱이다. 화면·문장·음성은 웹과 같은 파일을 쓰고, 문장 1,000개와 음성은 앱 안에 들어 있어 인터넷 없이도 쓸 수 있다.

```bash
cd app && npm install      # 처음 한 번
sh app/build-apk.sh        # app/android/app/build/outputs/apk/release/app-release.apk
```

- 문장이나 화면을 고쳤으면 `app/android/app/build.gradle`의 `versionCode`를 1 올리고 다시 빌드해 덮어 설치한다. 학습 기록은 남는다.
- 앱에서만 쓰는 동작은 `src/native.js`(뒤로 가기, 로그인 링크, 백업 저장)와 `BackupPlugin.java`에 있다.
- 로그인: 메일의 링크가 `com.okayasme.hanmunjang://login`으로 돌아온다. 수파베이스의 Authentication → URL Configuration → Redirect URLs에 이 주소가 있어야 한다.
- 지금은 이 PC의 디버그 키(`~/.android/debug.keystore`)로 서명한다. 키가 바뀌면 덮어 설치할 수 없다. 플레이스토어에 올릴 때는 업로드 전용 키를 따로 만든다.
- 빌드 캐시는 `GRADLE_USER_HOME`(기본 `/Volumes/Dev/.gradle-home`)에 둔다.
