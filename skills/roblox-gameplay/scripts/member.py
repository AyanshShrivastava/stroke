"""Submit an MP4 in 8 MiB chunks with the NAAG Studio Progression API.

Usage: python3 member.py GAME_URL RECORDING.mp4
Resume a submitted job: python3 member.py --resume JOB_ID
Use --token-stdin for a pasted NAAG Studio token, or use an existing NAAG_TOKEN or INTELFY_TOKEN.
Results appear in My recordings.
"""

import argparse
import getpass
import json
import os
import re
import sys
import time
import warnings
from http.client import HTTPException, HTTPSConnection
from pathlib import Path

ROOT = "/game-progression/api/v1/"
SIGN_IN = (
    "Click https://naagstudio.com/game-progression/#api and sign in with Continue with Discord. "
    "Under Personal access token, select Create token, then Copy. "
    "Paste only the NAAG Studio token into your private skill chat or use --token-stdin."
)


def read_pat():
    if sys.stdin.isatty():
        # Fail closed if the terminal cannot disable echo.
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            try:
                token = getpass.getpass("NAAG Studio token: ")
            except (getpass.GetPassWarning, EOFError):
                raise RuntimeError("Use a private input stream for the NAAG Studio token.") from None
    else:
        token = sys.stdin.readline(128)
    token = token.strip()
    if not re.fullmatch(r"igp_[A-Za-z0-9_-]{43}", token):
        raise RuntimeError("Expected a NAAG Studio personal access token. " + SIGN_IN)
    return token


def request(method, path, body=None, headers=None):
    connection = HTTPSConnection("naagstudio.com", timeout=180)
    try:
        connection.request(
            method,
            ROOT + path,
            body=body,
            headers={
                "Authorization": "Bearer " + os.environ["INTELFY_TOKEN"],
                **(headers or {}),
            },
        )
        response = connection.getresponse()
        data = response.read()
        if not (200 <= response.status < 300):
            reasons = {
                400: "Check the game link, MP4 format and submission limits.",
                401: SIGN_IN,
                403: "Check Discord server membership.",
                404: "No matching upload or recording.",
                409: "Upload offset mismatch.",
                428: "Update your client and review https://naagstudio.com/privacy before uploading.",
                429: "You can submit two videos per 24 hours across the website and API.",
                503: "Discord is temporarily unavailable.",
            }
            if response.status == 429:
                delay = response.getheader("Retry-After", "")
                if re.fullmatch(r"[0-9]{1,5}", delay):
                    reasons[429] += f" Try again in {(int(delay) + 59) // 60} minutes."
            raise RuntimeError(
                f"HTTP {response.status} "
                + reasons.get(response.status, "Check My recordings for details.")
            )
        return data if path.endswith("/csv") else json.loads(data)
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", nargs="?")
    parser.add_argument("recording", type=Path, nargs="?")
    parser.add_argument("--resume", metavar="JOB_ID")
    parser.add_argument(
        "--token-stdin", action="store_true",
        help="Read a NAAG Studio PAT from standard input for this command only",
    )
    parser.add_argument(
        "--check-auth", action="store_true",
        help="Check Discord membership without starting a recording or analysis",
    )
    args = parser.parse_args()
    if args.token_stdin:
        os.environ["INTELFY_TOKEN"] = read_pat()
    elif os.environ.get("NAAG_TOKEN"):
        os.environ["INTELFY_TOKEN"] = os.environ["NAAG_TOKEN"]
    if not os.environ.get("INTELFY_TOKEN", "").strip():
        parser.error(SIGN_IN)
    if args.check_auth:
        if args.game or args.recording or args.resume is not None:
            parser.error("Use --check-auth without a recording or job.")
        if request("GET", "me").get("member") is not True:
            raise RuntimeError("Could not confirm Discord membership.")
        print("Discord membership verified. No recording submitted.")
        return
    if args.resume is not None:
        if args.game or args.recording or not re.fullmatch("[0-9a-f]{32}", args.resume):
            parser.error("Use --resume with one 32-character recording ID.")
        key = args.resume
    else:
        if not args.game or not args.recording:
            parser.error("Provide a Roblox game URL and MP4 file, or --resume JOB_ID.")
        key = upload(args)
    poll(key)


def upload(args):
    path = args.recording
    game = re.split(r"[?#]", args.game.strip(), maxsplit=1)[0]
    if not re.fullmatch(
        r"https://(?:www\.)?roblox\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?games/[1-9][0-9]{0,18}(?:/[A-Za-z0-9_-]{1,100})?/?",
        game,
        re.IGNORECASE,
    ):
        raise RuntimeError("Use the Roblox game page URL.")
    print("NAAG Studio may keep your video and uploaded data indefinitely to train and improve "
          "our tools. See https://naagstudio.com/privacy", flush=True)
    with path.open("rb") as media:
        result = request(
            "POST",
            "uploads",
            json.dumps(
                {
                    "name": path.name,
                    "size": path.stat().st_size,
                    "game": game,
                }
            ),
            {"Content-Type": "application/json", "X-NAAG-Policy": "2026-12-16"},
        )
        key = result["id"]
        if not re.fullmatch("[0-9a-f]{32}", key):
            raise RuntimeError("Invalid recording ID.")
        print(f"Uploading {key}", flush=True)
        upload_path = "uploads/" + key
        offset = 0
        while True:
            chunk = media.read(result["chunk"])
            if not chunk:
                break
            reply = request(
                "PUT",
                upload_path,
                chunk,
                {
                    "Content-Type": "application/octet-stream",
                    "Upload-Offset": str(offset),
                },
            )
            offset += len(chunk)
            if reply["offset"] != offset:
                raise RuntimeError("Unexpected server offset")
        request("POST", upload_path + "/finish")
    return key


def poll(key):
    url = "progressions/" + key
    print(f"Checking {key}. To continue later, use --resume {key}", flush=True)
    deadline = time.monotonic() + 3600
    while time.monotonic() < deadline:
        job = request("GET", url)
        if job["status"] == "ready":
            csv = request("GET", url + "/csv")
            filename = f"progression-{key}.csv"
            with open(filename, "xb") as out:
                out.write(csv)
            print(f"Saved {filename}")
            return
        if job["status"] == "failed":
            raise RuntimeError("Analysis failed. Check My recordings for details.")
        time.sleep(15)
    raise RuntimeError("Polling stopped after one hour. Use --resume to continue.")


if __name__ == "__main__":
    try:
        main()
    except (HTTPException, ValueError, OSError, KeyError):
        sys.exit(
            "Request or file operation failed. Check My recordings before retrying."
        )
    except RuntimeError as exc:
        sys.exit(str(exc))
