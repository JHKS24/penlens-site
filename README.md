# PenLens site

PenLens 웹사이트(GitHub Pages, 빌드 도구 없는 정적 HTML과 CSS). 앱 코드는 여기 없습니다.

| 쪽 | 내용 |
| --- | --- |
| [index.html](https://jhks24.github.io/penlens-site/) | 홈: 왜 만들었나, 핵심 기능, 받기 |
| [features.html](https://jhks24.github.io/penlens-site/features.html) | 기능 자세히 |
| [install.html](https://jhks24.github.io/penlens-site/install.html) | 설치 안내, 서명 확인값 |
| [manual.html](https://jhks24.github.io/penlens-site/manual.html) | 매뉴얼(6장 22꼭지, 태블릿 0.9.17과 맥 build 104 기준) |
| [faq.html](https://jhks24.github.io/penlens-site/faq.html) | 자주 묻는 질문 |
| [drive.html](https://jhks24.github.io/penlens-site/drive.html) | Google Drive 안내(권한, 저장 파일, 지우는 법, 개발자용 설정) |
| [privacy.html](https://jhks24.github.io/penlens-site/privacy.html) | 개인정보처리방침 |

`style.css` 하나를 모든 쪽이 씁니다(앱과 같은 색, 다크 모드, 휴대폰 대응). `shots/`는 에뮬레이터 시험 노트에서 찍은 앱 화면을 긴 변 1600픽셀로 줄인 것입니다.

내려받을 파일은 이 저장소의 [Releases](https://github.com/JHKS24/penlens-site/releases)에 있습니다. 태블릿 앱(0.9.9부터)과 맥 앱(build 101부터)은 여기의 최신 릴리스를 토큰 없이 확인해 스스로 업데이트하므로, 릴리스마다 `PenLens-Next.apk`, `PenLens-Mac.zip`, `penlens-update.json`을 같이 올립니다.

`_tools/enable_ads.py`는 애드센스를 켜고 끄는 스크립트입니다(`<!-- ad-slot -->`는 index, install, drive에, `<!-- ads-privacy-ko/en -->`는 privacy에 있음). 밑줄로 시작하는 폴더라 사이트에는 올라가지 않습니다.
