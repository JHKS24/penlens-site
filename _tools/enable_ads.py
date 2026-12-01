#!/usr/bin/env python3
"""Turn Google AdSense on (or off) for jhks24.github.io in one step.

Jekyll on GitHub Pages skips folders that start with "_", so this script is not served.

    python3 _tools/enable_ads.py --pub ca-pub-1234567890123456 --eea-consent [--slot 1234567890]
    python3 _tools/enable_ads.py --disable

What it changes (nothing is committed or pushed; review with git diff, then commit both repos):
  penlens-site  index.html, install.html, drive.html: AdSense account meta tag and script in <head>;
                with --slot, a responsive ad unit at each <!-- ad-slot --> marker.
                privacy.html: the "ads on this website" section in Korean and English at the
                <!-- ads-privacy-ko/en --> markers, and a new effective date. No ads on this page.
  root site     (repository JHKS24.github.io, default ../user-site) index.html: the same meta tag
                and script, which is how AdSense verifies the site; ads.txt with the publisher line.

--eea-consent / --no-eea-consent: say whether a Google-certified consent message for the EEA,
the UK and Switzerland is on (AdSense, Privacy & messaging). The privacy text states it only
when it is on, so you have to choose one.
"""
import argparse
import datetime
import pathlib
import re
import sys

SITE = pathlib.Path(__file__).resolve().parent.parent
AD_PAGES = ["index.html", "install.html", "drive.html"]
PRIVACY = "privacy.html"
BEGIN, END = "<!-- ads:begin -->", "<!-- ads:end -->"
HEAD_ANCHOR = '<link rel="stylesheet" href="'
GOOGLE_CERT_ID = "f08c47fec0942fa0"  # Google's TAG certification authority ID for ads.txt


def head_block(pub):
    return (f'{BEGIN}\n<meta name="google-adsense-account" content="{pub}">\n'
            f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={pub}" '
            f'crossorigin="anonymous"></script>\n{END}\n')


def slot_block(pub, slot):
    return (f'{BEGIN}<!-- ad-slot -->\n  <div class="ad"><ins class="adsbygoogle" style="display:block" '
            f'data-ad-client="{pub}" data-ad-slot="{slot}" data-ad-format="auto" '
            f'data-full-width-responsive="true"></ins>\n  <script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script></div>\n  {END}')


def privacy_ko(eea):
    eea_line = ("\n    <li>유럽 경제 지역, 영국, 스위스에서 방문하면 광고 쿠키를 쓰기 전에 Google이 인증한 동의 관리 도구로 동의를 묻습니다.</li>"
                if eea else "")
    return f"""{BEGIN}<!-- ads-privacy-ko -->
  <h2 id="ads">이 웹사이트의 광고</h2>
  <p>이 웹사이트(jhks24.github.io)에는 Google AdSense 광고가 나옵니다. 광고는 웹사이트에만 있고 PenLens 앱에는 없습니다. 앱이 Google 계정과 Google Drive에서 받는 정보는 광고에 쓰지 않습니다.</p>
  <ul>
    <li>Google을 비롯한 제3자 광고 업체는 쿠키를 써서, 사용자가 이 웹사이트나 다른 웹사이트를 방문한 기록을 바탕으로 광고를 보여 줍니다.</li>
    <li>Google은 광고 쿠키로 Google과 파트너가 이 웹사이트와 인터넷의 다른 사이트 방문 기록에 맞춘 광고를 보여 줄 수 있게 합니다. 자세한 내용은 <a href="https://policies.google.com/technologies/partner-sites">Google이 파트너 사이트의 정보를 사용하는 방식</a>에 있습니다.</li>
    <li>맞춤 광고는 <a href="https://adssettings.google.com">Google 광고 설정</a>에서 끌 수 있습니다. 다른 업체의 맞춤 광고 쿠키는 <a href="https://www.aboutads.info/choices/">www.aboutads.info</a>에서 끌 수 있습니다.</li>{eea_line}
  </ul>
  <p>PenLens 개발자는 AdSense에서 광고 수익과 노출 수 같은 합계만 보고, 방문자 한 사람 한 사람을 알아보는 정보는 받지 않습니다.</p>
  {END}"""


def privacy_en(eea):
    eea_line = ("\n      <li>Visitors from the EEA, the UK and Switzerland are asked for consent through a Google-certified consent management platform before advertising cookies are used.</li>"
                if eea else "")
    return f"""{BEGIN}<!-- ads-privacy-en -->
    <h3 id="ads-en">Advertising on this website</h3>
    <p>This website (jhks24.github.io) shows Google AdSense ads. The ads are on the website only; the PenLens apps contain no ads, and data the apps receive from Google accounts and Google Drive is never used for advertising.</p>
    <ul>
      <li>Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites.</li>
      <li>Google's use of advertising cookies enables it and its partners to serve ads based on visits to this site and/or other sites on the Internet. See <a href="https://policies.google.com/technologies/partner-sites">how Google uses information from sites that use its services</a>.</li>
      <li>Users may opt out of personalized advertising in <a href="https://adssettings.google.com">Google Ads Settings</a>, and out of other vendors' personalized advertising cookies at <a href="https://www.aboutads.info/choices/">www.aboutads.info</a>.</li>{eea_line}
    </ul>
    <p>The developer sees only totals such as earnings and impressions in AdSense and receives nothing that identifies individual visitors.</p>
    {END}"""


def strip_blocks(text):
    """Remove every inserted block; markers saved inside a block come back."""
    def back(m):
        inner, newline = m.group(1), m.group(2)
        marker = re.match(r"<!-- (ad-slot|ads-privacy-ko|ads-privacy-en) -->", inner)
        return marker.group(0) + newline if marker else ""
    text = re.sub(re.escape(BEGIN) + r"(.*?)" + re.escape(END) + r"(\n?)", back, text, flags=re.S)
    return text


def set_dates(text, day):
    ko = f"시행일 {day.year}년 {day.month}월 {day.day}일"
    en = f"Effective {day.strftime('%B')} {day.day}, {day.year}."
    text, a = re.subn(r"시행일 \d{4}년 \d{1,2}월 \d{1,2}일", ko, text)
    text, b = re.subn(r"Effective [A-Z][a-z]+ \d{1,2}, \d{4}\.", en, text)
    if a != 1 or b != 1:
        sys.exit("privacy.html: could not find exactly one Korean and one English effective date.")
    return text


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pub", help="AdSense publisher ID, ca-pub- and 16 digits")
    ap.add_argument("--slot", help="display ad unit ID (10 digits); without it, Auto ads decide placement")
    eea = ap.add_mutually_exclusive_group()
    eea.add_argument("--eea-consent", dest="eea", action="store_true", default=None)
    eea.add_argument("--no-eea-consent", dest="eea", action="store_false")
    ap.add_argument("--root", default=str(SITE.parent / "user-site"), help="local clone of JHKS24.github.io")
    ap.add_argument("--date", help="new effective date of the privacy policy, YYYY-MM-DD (default today)")
    ap.add_argument("--disable", action="store_true", help="remove everything this script added")
    args = ap.parse_args()

    root = pathlib.Path(args.root).expanduser().resolve()
    if not (root / "index.html").is_file():
        sys.exit(f"Root site not found: {root} (clone JHKS24.github.io there or pass --root)")
    day = datetime.date.fromisoformat(args.date) if args.date else datetime.date.today()
    pages = [SITE / p for p in AD_PAGES] + [root / "index.html"]
    privacy = SITE / PRIVACY

    if args.disable:
        for page in pages:
            page.write_text(strip_blocks(page.read_text()))
        text = privacy.read_text()
        if BEGIN in text:
            privacy.write_text(set_dates(strip_blocks(text), day))
        (root / "ads.txt").unlink(missing_ok=True)
        print("Ads removed. Review with git diff in both repositories, then commit and push.")
        return

    if not args.pub or not re.fullmatch(r"ca-pub-\d{16}", args.pub):
        sys.exit("--pub must look like ca-pub-1234567890123456 (AdSense, Account, Account information).")
    if args.slot and not re.fullmatch(r"\d{10}", args.slot):
        sys.exit("--slot must be the 10-digit data-ad-slot of a display ad unit.")
    if args.eea is None:
        sys.exit("Choose --eea-consent (Google's European regulations message is on) or --no-eea-consent.")
    for page in pages + [privacy]:
        if BEGIN in page.read_text():
            sys.exit(f"{page.name} already has ads; run --disable first to change them.")

    for page in pages:
        text = page.read_text()
        if text.count(HEAD_ANCHOR) != 1:
            sys.exit(f"{page}: expected one stylesheet link to place the AdSense script after.")
        at = text.index(HEAD_ANCHOR)
        at = text.index("\n", at) + 1
        text = text[:at] + head_block(args.pub) + text[at:]
        if args.slot:
            text = text.replace("<!-- ad-slot -->", slot_block(args.pub, args.slot))
        page.write_text(text)

    text = privacy.read_text()
    for marker, block in (("<!-- ads-privacy-ko -->", privacy_ko(args.eea)), ("<!-- ads-privacy-en -->", privacy_en(args.eea))):
        if text.count(marker) != 1:
            sys.exit(f"privacy.html: marker {marker} not found exactly once.")
        text = text.replace(marker, block)
    privacy.write_text(set_dates(text, day))

    pub_digits = args.pub.removeprefix("ca-")
    (root / "ads.txt").write_text(f"google.com, {pub_digits}, DIRECT, {GOOGLE_CERT_ID}\n")
    print("Ads added. Review with git diff in both repositories, then commit and push both.")
    print(f"Check after publishing: https://jhks24.github.io/ads.txt and the AdSense Sites page.")


if __name__ == "__main__":
    main()
