# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
import socket

import net

V6 = (socket.AF_INET6, 1, 6, "", ("::1", 443))
V4 = (socket.AF_INET, 1, 6, "", ("1.1.1.1", 443))


def test_ipv4_first_orders_stable():
    infos = [V6, V4, (socket.AF_INET6, 1, 6, "", ("::2", 443)), (socket.AF_INET, 1, 6, "", ("1.1.1.2", 443))]
    assert [i[4][0] for i in net.ipv4_first(infos)] == ["1.1.1.1", "1.1.1.2", "::1", "::2"]


def test_install_makes_getaddrinfo_return_ipv4_first_and_is_idempotent(monkeypatch):
    calls = []
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **k: calls.append(1) or [V6, V4])
    net.install()
    net.install()
    assert socket.getaddrinfo("x", 443) == [V4, V6]
    assert len(calls) == 1  # not wrapped twice
