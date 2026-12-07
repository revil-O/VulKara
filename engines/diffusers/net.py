# SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
# Copyright (C) 2026 Oliver Schmidt
"""IPv4 before IPv6 for the engine's downloads: a black-holed IPv6 route costs a full timeout per address.
main.py calls install() at import, so every engine process (and the helpers it spawns through main.py) has it."""
import socket
import urllib.parse
import urllib.request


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


class HttpsOnlyRedirect(urllib.request.HTTPRedirectHandler):
    """A redirect may not leave https, and a token does not follow it to another host (urllib copies it to any host).
    The engine's urllib downloads (previews, radar, Civitai) use it."""
    error = ValueError, "Redirected to a plain http address"

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if urllib.parse.urlparse(newurl).scheme != "https":
            raise self.error[0](self.error[1])
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlparse(newurl).hostname != urllib.parse.urlparse(req.full_url).hostname:
            new.remove_header("Authorization")
        return new
