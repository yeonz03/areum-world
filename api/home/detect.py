"""Vercel 서버 함수: POST /api/home/detect (홈 사진 판별).

판별 코드는 홈의 로컬 서버(proto/screens/home/server.py)를 그대로 쓴다. 두 벌로 나뉘지 않게 하려고
여기서는 그 Handler를 물려받기만 한다. GEMINI_API_KEY는 Vercel 환경 변수에 있다.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "proto" / "screens" / "home"))
import server  # noqa: E402  (vercel.json의 includeFiles로 함께 올라간다)


class handler(server.Handler):
    pass
