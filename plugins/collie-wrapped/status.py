#!/usr/bin/env python3
"""Collie status_cmd probe: returns web_url only after process identity + HMAC challenge verify."""

import json

from service import ServiceError, VERSION, collie_root, status


def main() -> int:
    try:
        payload, code = status(collie_root())
    except (OSError, ValueError, ServiceError):
        payload, code = {
            "state": "error",
            "summary": "状态读取失败，入口已关闭",
            "version": VERSION,
        }, 1
    print(json.dumps(payload, ensure_ascii=False))
    return code


if __name__ == "__main__":
    raise SystemExit(main())
