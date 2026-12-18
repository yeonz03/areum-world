"""PR이 화면 폴더를 고쳤으면, 그 화면 README '변경 이력' 표에 새 버전 줄이 더해졌는지 검사한다 (docs/버전관리.md)."""
import re
import subprocess
import sys

SCREENS = {"home": "홈", "guide": "가이드", "town": "우리 동네", "settings": "설정"}


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).stdout


def rows(text):
    lines = text.splitlines()
    if "## 변경 이력" not in lines:
        return []
    out = []
    for line in lines[lines.index("## 변경 이력") + 1:]:
        if line.startswith("## "):
            break
        if line.startswith("|") and not re.fullmatch(r"\|[\s|:-]+\|", line):
            out.append([c.strip() for c in line.strip("|").split("|")])
    return out[1:]  # 머리줄 제외


def version(v):
    m = re.fullmatch(r"v(\d+)\.(\d+)", v)
    return (int(m[1]), int(m[2])) if m else None


def main(base):
    changed = git("diff", "--name-only", base, "HEAD").split()
    problems = []
    for key, name in SCREENS.items():
        folder, readme = f"proto/screens/{key}/", f"proto/screens/{key}/README.md"
        files = [f for f in changed if f.startswith(folder) and f != readme]
        if not files:
            continue
        before, after = rows(git("show", f"{base}:{readme}")), rows(git("show", f"HEAD:{readme}"))
        if len(after) <= len(before) or after[:len(before)] != before:
            problems.append(f"{name}: {readme} '변경 이력' 표 맨 아래에 새 버전 줄을 더해 주세요 (기존 줄은 그대로).")
            continue
        new, old = version(after[-1][0]), version(before[-1][0]) if before else (0, 0)
        if not new or new <= old or not re.fullmatch(r"\d{4}\.\d{2}\.\d{2}", after[-1][1]):
            problems.append(f"{name}: 새 줄의 버전은 이전({before[-1][0] if before else '없음'})보다 높게 v0.0 형식으로, 날짜는 YYYY.MM.DD로 적어 주세요.")
            continue
        print(f"{name}: {before[-1][0] if before else '없음'} → {after[-1][0]}")
    for p in problems:
        print(f"::error::{p}")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
