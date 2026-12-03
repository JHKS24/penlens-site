# PenLens site

PenLens 웹사이트(GitHub Pages, 빌드 도구 없는 정적 HTML과 CSS). 앱 코드는 여기 없습니다.

| 쪽 | 내용 |
| --- | --- |
| [index.html](https://jhks24.github.io/penlens-site/) | 홈: 만든 이유(만든 사람의 말과 1분 영상), 수업 하나의 흐름, 필요한 넷, 받기 |
| [features.html](https://jhks24.github.io/penlens-site/features.html) | 기능: AI 창과 번역, 녹음과 수업, 태블릿과 맥, 필기 도구 |
| [install.html](https://jhks24.github.io/penlens-site/install.html) | 설치 안내, 서명 확인값 |
| [manual.html](https://jhks24.github.io/penlens-site/manual.html) | 매뉴얼(6장 19꼭지, 태블릿 0.9.17과 맥 build 104 기준) |
| [faq.html](https://jhks24.github.io/penlens-site/faq.html) | 자주 묻는 질문 |
| [drive.html](https://jhks24.github.io/penlens-site/drive.html) | Google Drive 안내(권한, 저장 파일, 지우는 법, 개발자용 설정) |
| [privacy.html](https://jhks24.github.io/penlens-site/privacy.html) | 개인정보처리방침 |

`style.css` 하나를 모든 쪽이 씁니다. 디자인 규칙: 사람의 사정(제목, 만든 이유)은 마루 부리, 앱이 하는 일과 사실은 시스템 글꼴. 꼬리표, 칩, 카드 상자는 쓰지 않고, 앱 그림은 책상 색(`#EEF1F6`) 띠 위에만 둡니다. 색은 앱과 같은 파랑 `#364D9B` 하나, 밝은 화면만.

- `media/`의 기기 그림(`ask`, `missed`, `dictation`, `translate`, `transcribe`, `sync`)은 이야기 영상의 앱 화면을 글자 없이 뽑은 것입니다: `promo`에서 `node site-stills.mjs`. `real-*`는 실제 앱 화면(에뮬레이터, 2560x1600 원본)에서 시험 노트 이름이 안 보이게 자른 조각, `penlens-story.mp4`는 홈의 1분 영상입니다.
- `shots/`는 매뉴얼이 쓰는 실제 앱 화면(긴 변 1600픽셀)입니다.
- `fonts/`는 마루 부리 Regular와 SemiBold(네이버, SIL Open Font License 1.1, `fonts/OFL.txt`).

내려받을 파일은 이 저장소의 [Releases](https://github.com/JHKS24/penlens-site/releases)에 있습니다. 태블릿 앱(0.9.9부터)과 맥 앱(build 101부터)은 여기의 최신 릴리스를 토큰 없이 확인해 스스로 업데이트하므로, 릴리스마다 `PenLens-Next.apk`, `PenLens-Mac.zip`, `penlens-update.json`을 같이 올립니다.

`_tools/enable_ads.py`는 애드센스를 켜고 끄는 스크립트입니다(`<!-- ad-slot -->`는 index, install, drive에, `<!-- ads-privacy-ko/en -->`는 privacy에 있음). 밑줄로 시작하는 폴더라 사이트에는 올라가지 않습니다.
