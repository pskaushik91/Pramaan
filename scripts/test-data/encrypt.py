"""Encrypt or decrypt an OOXML workbook with msoffcrypto-tool.

Usage: .venv/bin/python scripts/test-data/encrypt.py encrypt|decrypt PASSWORD < in > out

Reads the workbook from stdin and writes the result to stdout. Exits non-zero with a
message on stderr when the password is wrong or the input cannot be processed.
"""
import io
import sys

import msoffcrypto


def main() -> int:
    if len(sys.argv) != 3 or sys.argv[1] not in ("encrypt", "decrypt"):
        sys.stderr.write("usage: encrypt.py encrypt|decrypt PASSWORD < in > out\n")
        return 2
    mode, password = sys.argv[1], sys.argv[2]
    data = sys.stdin.buffer.read()
    out = io.BytesIO()
    try:
        office_file = msoffcrypto.OfficeFile(io.BytesIO(data))
        if mode == "encrypt":
            office_file.encrypt(password, out)
        else:
            office_file.load_key(password=password, verify_password=True)
            office_file.decrypt(out)
    except Exception as exc:  # noqa: BLE001 - report any msoffcrypto failure to the caller
        sys.stderr.write(f"{mode} failed: {type(exc).__name__}: {exc}\n")
        return 1
    sys.stdout.buffer.write(out.getvalue())
    return 0


if __name__ == "__main__":
    sys.exit(main())
