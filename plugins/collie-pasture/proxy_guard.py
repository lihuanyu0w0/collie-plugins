"""Verify a local Collie reverse proxy using the live Linux / macOS TCP connection."""

from __future__ import annotations

import os
from pathlib import Path
import pwd
import socket
import stat
import struct
import subprocess
import sys

from service import darwin_pidpath, darwin_process_started, hub_port

PROC_TCP_PATH = Path("/proc/self/net/tcp")
PROC_TCP6_PATH = Path("/proc/self/net/tcp6")
_LSOF = "/usr/sbin/lsof"
_DARWIN_TCP_CONNECTION_INFO = 0x106
_DARWIN_TCPS_ESTABLISHED = 4
_LSOF_ESCAPES = {
    ord(b"\\"): b"\\",
    ord(b"b"): b"\b",
    ord(b"f"): b"\f",
    ord(b"n"): b"\n",
    ord(b"r"): b"\r",
    ord(b"t"): b"\t",
}
_HEX_BYTES = set(b"0123456789abcdefABCDEF")


def _proc_ipv4_hex(addr: str) -> str:
    return f"{int.from_bytes(socket.inet_aton(addr), sys.byteorder):08X}"


def _proc_ipv6_hex(addr: str) -> str:
    words = struct.unpack("=4I", socket.inet_pton(socket.AF_INET6, addr))
    return "".join(f"{w:08X}" for w in words)


def _binaries() -> list[os.stat_result]:
    home = Path(pwd.getpwuid(os.getuid()).pw_dir)
    search_dirs: list[Path] = [
        home / ".local/bin",
        Path("/usr/local/bin"),
        Path("/usr/bin"),
    ]
    for raw in os.environ.get("PATH", "").split(os.pathsep):
        raw = raw.strip()
        if not raw:
            continue
        p = Path(raw)
        if p.is_absolute():
            search_dirs.append(p)

    trusted: list[os.stat_result] = []
    seen_dirs: set[Path] = set()
    seen_files: set[tuple[int, int]] = set()
    for directory in search_dirs:
        if directory in seen_dirs:
            continue
        seen_dirs.add(directory)
        try:
            # stat() follows symlinks so symlinked installs and PATH-installed collie binaries
            # are resolved and verified against the target file's ownership and write permissions.
            info = (directory / "collie").stat()
        except OSError:
            continue
        if stat.S_ISREG(info.st_mode) and info.st_uid in (0, os.getuid()) and not info.st_mode & 0o022:
            key = (info.st_dev, info.st_ino)
            if key not in seen_files:
                seen_files.add(key)
                trusted.append(info)
    return trusted


def _candidates(root: Path):
    hint_pid: str | None = None
    try:
        fd = os.open(root / "hub.pid", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError:
        fd = None
    if fd is not None:
        try:
            with os.fdopen(fd, "rb") as file:
                info = os.fstat(file.fileno())
                if stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and info.st_nlink == 1:
                    raw = file.read(32)
                    if len(raw) < 32:
                        value = raw.strip()
                        if value.isdigit() and len(value) <= 10 and int(value) > 1:
                            hint_pid = str(int(value))
                            yield Path("/proc") / hint_pid
        except OSError:
            pass

    # Fallback to scanning /proc if hub.pid is missing, invalid, or stale.
    try:
        for proc in Path("/proc").iterdir():
            if proc.name.isdecimal() and proc.name != hint_pid:
                yield proc
    except OSError:
        return


def _sockets(
    connection: socket.socket,
    port: int,
    *,
    tcp_path: Path = PROC_TCP_PATH,
    tcp6_path: Path = PROC_TCP6_PATH,
) -> tuple[int, set[int]] | None:
    local, peer = connection.getsockname(), connection.getpeername()
    if local[0] != "127.0.0.1" or peer[0] != local[0]:
        return None
    uid = os.getuid()
    loopback4 = _proc_ipv4_hex(local[0])
    server4 = f"{loopback4}:{local[1]:04X}"
    client4 = f"{loopback4}:{peer[1]:04X}"
    accepted_key = (server4, client4, "01")
    outbound_key = (client4, server4, "01")

    port_hex = f"{port:04X}"
    v4_listeners = {
        (f"{loopback4}:{port_hex}", "00000000:0000", "0A"),
        (f"00000000:{port_hex}", "00000000:0000", "0A"),
    }
    zero6 = "0" * 32
    v6_zero_rem = f"{zero6}:0000"
    v6_mapped_lo = _proc_ipv6_hex("::ffff:127.0.0.1")
    v6_listeners = {
        (f"{zero6}:{port_hex}", v6_zero_rem, "0A"),
        (f"{_proc_ipv6_hex('::1')}:{port_hex}", v6_zero_rem, "0A"),
        (f"{v6_mapped_lo}:{port_hex}", v6_zero_rem, "0A"),
    }
    outbound6_key = (f"{v6_mapped_lo}:{peer[1]:04X}", f"{v6_mapped_lo}:{local[1]:04X}", "01")

    accepted_inode: int | None = None
    outbound_inode: int | None = None
    listener_inodes: set[int] = set()

    with open(tcp_path, encoding="ascii") as table:
        next(table, None)
        for line in table:
            row = line.split()
            if len(row) < 10:
                continue
            key = (row[1], row[2], row[3])
            if key == accepted_key:
                if accepted_inode is not None or int(row[7]) != uid or int(row[9]) <= 0:
                    return None
                accepted_inode = int(row[9])
            elif key == outbound_key:
                if outbound_inode is not None or int(row[7]) != uid or int(row[9]) <= 0:
                    return None
                outbound_inode = int(row[9])
            elif key in v4_listeners:
                inode = int(row[9])
                if int(row[7]) == uid and inode > 0:
                    listener_inodes.add(inode)

    try:
        with open(tcp6_path, encoding="ascii") as table6:
            next(table6, None)
            for line in table6:
                row = line.split()
                if len(row) < 10:
                    continue
                key = (row[1], row[2], row[3])
                if key in v6_listeners:
                    inode = int(row[9])
                    if int(row[7]) == uid and inode > 0:
                        listener_inodes.add(inode)
                elif key == outbound6_key:
                    if outbound_inode is not None or int(row[7]) != uid or int(row[9]) <= 0:
                        return None
                    outbound_inode = int(row[9])
    except FileNotFoundError:
        pass

    if (
        accepted_inode is None
        or outbound_inode is None
        or not listener_inodes
        or accepted_inode != os.fstat(connection.fileno()).st_ino
    ):
        return None
    return outbound_inode, listener_inodes


def _ticks(proc: Path) -> int:
    fields = (proc / "stat").read_bytes().rsplit(b")", 1)[1].split()
    return 0 if fields[0] in (b"Z", b"X") else int(fields[19])


def _owns(
    proc: Path,
    binary: os.stat_result,
    db: Path,
    outbound_inode: int,
    listener_inodes: set[int],
) -> bool:
    ticks = _ticks(proc)
    if ticks <= 0 or proc.stat().st_uid != os.getuid():
        return False
    outbound_target = f"socket:[{outbound_inode}]"
    listener_targets = {f"socket:[{inode}]" for inode in listener_inodes}
    has_outbound = False
    has_listener = False
    has_db = False
    for fd in (proc / "fd").iterdir():
        try:
            target = os.readlink(fd)
            if target == str(db):
                has_db = fd.samefile(db)
            elif target == outbound_target:
                has_outbound = True
            elif target in listener_targets:
                has_listener = True
        except FileNotFoundError:
            continue
        if has_db and has_outbound and has_listener:
            return (
                os.path.samestat(binary, (proc / "exe").stat())
                and proc.stat().st_uid == os.getuid()
                and _ticks(proc) == ticks
            )
    return False


def _unescape_lsof_bytes(raw: bytes) -> str:
    if b"\\" not in raw:
        return raw.decode("utf-8", "surrogateescape")
    out = bytearray()
    i = 0
    n = len(raw)
    while i < n:
        ch = raw[i]
        if ch == 0x5C and i + 1 < n:
            nxt = raw[i + 1]
            if nxt in _LSOF_ESCAPES:
                out.extend(_LSOF_ESCAPES[nxt])
                i += 2
                continue
            if nxt == 0x78 and i + 3 < n and raw[i + 2] in _HEX_BYTES and raw[i + 3] in _HEX_BYTES:
                out.append(int(raw[i + 2 : i + 4], 16))
                i += 4
                continue
        out.append(ch)
        i += 1
    return out.decode("utf-8", "surrogateescape")


def _parse_lsof_nul(raw: bytes) -> list[dict]:
    records = []
    cur_pid = None
    cur_uid = None
    for line in raw.split(b"\n"):
        if not line:
            continue
        fields = [tok for tok in line.split(b"\x00") if tok]
        if not fields:
            continue
        first = fields[0]
        if first.startswith(b"p"):
            cur_pid = None
            cur_uid = None
            for tok in fields:
                tag = tok[:1]
                val = tok[1:].decode("utf-8", "surrogateescape")
                if tag == b"p" and val.isdecimal():
                    cur_pid = int(val)
                elif tag == b"u" and val.isdecimal():
                    cur_uid = int(val)
        elif first.startswith(b"f") and cur_pid is not None and cur_uid is not None:
            rec = {
                "pid": cur_pid,
                "uid": cur_uid,
                "fd": "",
                "type": "",
                "dev": None,
                "inode": None,
                "name": "",
                "state": "",
            }
            for tok in fields:
                tag = tok[:1]
                if tag == b"n":
                    rec["name"] = _unescape_lsof_bytes(tok[1:])
                    continue
                val = tok[1:].decode("utf-8", "surrogateescape")
                if tag == b"f":
                    rec["fd"] = val
                elif tag == b"t":
                    rec["type"] = val
                elif tag == b"D":
                    if val.startswith(("0x", "0X")):
                        try:
                            dev = int(val, 16)
                            if dev >= 0:
                                rec["dev"] = dev
                        except ValueError:
                            pass
                    elif val.isdecimal():
                        rec["dev"] = int(val)
                elif tag == b"i" and val.isdecimal():
                    rec["inode"] = int(val)
                elif tag == b"T" and val.startswith("ST="):
                    rec["state"] = val[3:]
            records.append(rec)
    return records


def _darwin_lsof(*args: str) -> list[dict]:
    try:
        res = subprocess.run(
            [_LSOF, "-nPl", *args],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=3,
        )
    except (OSError, subprocess.SubprocessError):
        return []
    if res.returncode not in (0, 1) or not res.stdout:
        return []
    return _parse_lsof_nul(res.stdout)


def _darwin_dev_matches(rec_dev: int | None, st_dev: int) -> bool:
    if rec_dev is None:
        return False
    return rec_dev == st_dev or rec_dev == (st_dev & 0xFFFFFFFF)


def _darwin_tcp_established(connection: socket.socket) -> bool:
    return (
        connection.getsockopt(socket.IPPROTO_TCP, _DARWIN_TCP_CONNECTION_INFO, 1)
        == bytes([_DARWIN_TCPS_ESTABLISHED])
    )


def _darwin_listener_matches(rec: dict, port: int) -> bool:
    if not rec["fd"].isdecimal() or rec["state"] != "LISTEN":
        return False
    name = rec["name"]
    if rec["type"] == "IPv4":
        return name in (f"127.0.0.1:{port}", f"*:{port}")
    if rec["type"] == "IPv6":
        return name in (
            f"*:{port}",
            f"[::]:{port}",
            f"[::1]:{port}",
            f"127.0.0.1:{port}",
            f"[::ffff:127.0.0.1]:{port}",
        )
    return False


def _darwin_hub_pid_hint(root: Path) -> int | None:
    try:
        fd = os.open(root / "hub.pid", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError:
        return None
    try:
        with os.fdopen(fd, "rb") as file:
            info = os.fstat(file.fileno())
            if stat.S_ISREG(info.st_mode) and info.st_uid == os.getuid() and info.st_nlink == 1:
                raw = file.read(32)
                if len(raw) < 32:
                    value = raw.strip()
                    if value.isdigit() and len(value) <= 10 and int(value) > 1:
                        return int(value)
    except OSError:
        pass
    return None


def _darwin_peer_pids(connection: socket.socket, local_port: int, peer_port: int) -> list[int]:
    uid = os.getuid()
    self_pid = os.getpid()
    self_fd = str(connection.fileno())
    accepted_names = {
        f"127.0.0.1:{local_port}->127.0.0.1:{peer_port}",
        f"[::ffff:127.0.0.1]:{local_port}->[::ffff:127.0.0.1]:{peer_port}",
    }
    outbound_names = {
        f"127.0.0.1:{peer_port}->127.0.0.1:{local_port}",
        f"[::ffff:127.0.0.1]:{peer_port}->[::ffff:127.0.0.1]:{local_port}",
    }
    records = _darwin_lsof(
        "-a", "-u", str(uid), f"-iTCP@127.0.0.1:{local_port}", "-sTCP:ESTABLISHED", "-F", "pufntT0"
    )
    accepted_ok = False
    peers: list[int] = []
    seen: set[int] = set()
    for rec in records:
        if rec["uid"] != uid or not rec["fd"].isdecimal() or rec["state"] != "ESTABLISHED":
            continue
        if rec["type"] not in ("IPv4", "IPv6"):
            continue
        if rec["pid"] == self_pid and rec["fd"] == self_fd and rec["name"] in accepted_names:
            accepted_ok = True
        elif rec["name"] in outbound_names and rec["pid"] not in seen:
            seen.add(rec["pid"])
            peers.append(rec["pid"])
    return peers if accepted_ok else []


def _darwin_owns(
    pid: int,
    binaries: list[os.stat_result],
    db_stat: os.stat_result,
    local_port: int,
    peer_port: int,
    port: int,
) -> bool:
    started = darwin_process_started(pid)
    if started <= 0:
        return False
    exe_path = darwin_pidpath(pid)
    if not exe_path:
        return False
    try:
        exe_stat = Path(exe_path).resolve().stat()
    except OSError:
        return False
    if not any(os.path.samestat(exe_stat, b) for b in binaries):
        return False
    uid = os.getuid()
    outbound_names = {
        f"127.0.0.1:{peer_port}->127.0.0.1:{local_port}",
        f"[::ffff:127.0.0.1]:{peer_port}->[::ffff:127.0.0.1]:{local_port}",
    }
    seen_txt = False
    has_exe = False
    has_outbound = False
    has_listener = False
    has_db = False
    for rec in _darwin_lsof("-a", "-p", str(pid), "-u", str(uid), "-F", "pufDinTt0"):
        if rec["pid"] != pid or rec["uid"] != uid:
            continue
        if rec["fd"] == "txt":
            if rec["type"] == "REG" and not seen_txt:
                seen_txt = True
                if _darwin_dev_matches(rec["dev"], exe_stat.st_dev) and rec["inode"] == exe_stat.st_ino:
                    has_exe = True
                else:
                    return False
        elif rec["fd"].isdecimal():
            if rec["type"] == "REG":
                if (
                    _darwin_dev_matches(rec["dev"], db_stat.st_dev)
                    and rec["inode"] == db_stat.st_ino
                    and rec["name"]
                ):
                    try:
                        fd_stat = os.lstat(rec["name"])
                        if stat.S_ISREG(fd_stat.st_mode) and os.path.samestat(fd_stat, db_stat):
                            has_db = True
                    except OSError:
                        continue
            elif rec["type"] in ("IPv4", "IPv6"):
                if rec["state"] == "ESTABLISHED" and rec["name"] in outbound_names:
                    has_outbound = True
                elif _darwin_listener_matches(rec, port):
                    has_listener = True
        if has_exe and has_db and has_outbound and has_listener:
            recheck_path = darwin_pidpath(pid)
            if not recheck_path:
                return False
            try:
                recheck_stat = Path(recheck_path).resolve().stat()
            except OSError:
                return False
            return bool(
                darwin_process_started(pid) == started
                and os.path.samestat(exe_stat, recheck_stat)
            )
    return False


def _darwin_trusted_hub(root: Path, connection: socket.socket, port: int) -> bool:
    local, peer = connection.getsockname(), connection.getpeername()
    if local[0] != "127.0.0.1" or peer[0] != local[0]:
        return False
    if not _darwin_tcp_established(connection):
        return False
    binaries = _binaries()
    if not binaries:
        return False
    db_stat = (root / "herd.db").resolve(strict=True).stat()
    hint_pid = _darwin_hub_pid_hint(root)
    checked: set[int] = set()
    if hint_pid is not None:
        checked.add(hint_pid)
        try:
            if _darwin_owns(hint_pid, binaries, db_stat, local[1], peer[1], port):
                return (
                    hub_port(root) == port
                    and _darwin_tcp_established(connection)
                    and connection.getsockname() == local
                    and connection.getpeername() == peer
                )
        except (OSError, IndexError, ValueError):
            pass
    for pid in _darwin_peer_pids(connection, local[1], peer[1]):
        if pid in checked:
            continue
        checked.add(pid)
        try:
            if _darwin_owns(pid, binaries, db_stat, local[1], peer[1], port):
                return (
                    hub_port(root) == port
                    and _darwin_tcp_established(connection)
                    and connection.getsockname() == local
                    and connection.getpeername() == peer
                )
        except (OSError, IndexError, ValueError):
            continue
    return False


def trusted_hub(root: Path, connection: socket.socket) -> bool:
    """Require the current profile's Hub to own both listener and peer, per request."""
    try:
        if connection.family != socket.AF_INET or connection.type != socket.SOCK_STREAM:
            return False
        port = hub_port(root)
        if not port:
            return False
        if sys.platform == "darwin":
            return _darwin_trusted_hub(root, connection, port)
        sockets = _sockets(connection, port)
        if not sockets:
            return False
        outbound_inode, listener_inodes = sockets
        binaries = _binaries()
        if not binaries:
            return False
        for proc in _candidates(root):
            try:
                exe = (proc / "exe").stat()
                if any(os.path.samestat(exe, b) for b in binaries) and _owns(
                    proc, exe, root / "herd.db", outbound_inode, listener_inodes
                ):
                    return (
                        hub_port(root) == port
                        and connection.getsockopt(socket.IPPROTO_TCP, socket.TCP_INFO, 1) == b"\x01"
                    )
            except (OSError, IndexError, ValueError):
                continue
    except (OSError, IndexError, KeyError, ValueError, AttributeError):
        pass
    return False
