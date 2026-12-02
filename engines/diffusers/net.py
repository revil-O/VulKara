# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""IPv4 before IPv6 for the engine's downloads: a black-holed IPv6 route costs a full timeout per address.
main.py calls install() at import, so every engine process (and the helpers it spawns through main.py) has it."""
import socket


def ipv4_first(infos):
    """getaddrinfo results with IPv4 first (stable)."""
    return sorted(infos, key=lambda i: i[0] != socket.AF_INET)


def install():
    """All name lookups of this process (requests, httpx, urllib) return IPv4 first; same results, only the order."""
    if getattr(socket.getaddrinfo, "v4_first", False):
        return
    orig = socket.getaddrinfo
    socket.getaddrinfo = lambda *a, **k: ipv4_first(orig(*a, **k))
    socket.getaddrinfo.v4_first = True
