"""Código de 6 dígitos do aplicativo autenticador (TOTP, RFC 6238), sem biblioteca externa.

Funciona com Google Authenticator, Microsoft Authenticator, Authy e outros: segredo em base32,
passos de 30 segundos, HMAC-SHA1, 6 dígitos.
"""
import base64
import hashlib
import hmac
import secrets
import struct
import time
import urllib.parse

PASSO = 30
JANELA = 1          # aceita o código do passo anterior e do seguinte (relógio do celular um pouco fora)


def novo_segredo():
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def _chave(segredo):
    s = segredo.strip().replace(" ", "").upper()
    return base64.b32decode(s + "=" * (-len(s) % 8))


def codigo(segredo, passo):
    h = hmac.new(_chave(segredo), struct.pack(">Q", passo), hashlib.sha1).digest()
    o = h[-1] & 0x0F
    return f"{(struct.unpack('>I', h[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"


def verificar(segredo, digitado, ultimo_passo=None, agora=None):
    """Devolve o passo aceito (para não aceitar o mesmo código duas vezes) ou None."""
    d = "".join(c for c in str(digitado or "") if c.isdigit())
    if len(d) != 6 or not segredo:
        return None
    atual = int((agora or time.time()) // PASSO)
    for p in range(atual - JANELA, atual + JANELA + 1):
        if ultimo_passo is not None and p <= int(ultimo_passo):
            continue
        if hmac.compare_digest(codigo(segredo, p), d):
            return p
    return None


def uri(segredo, conta, emissor="TP DASH"):
    """Endereço otpauth:// que o aplicativo lê pelo QR Code."""
    rotulo = urllib.parse.quote(f"{emissor}:{conta}")
    return f"otpauth://totp/{rotulo}?secret={segredo}&issuer={urllib.parse.quote(emissor)}&digits=6&period={PASSO}"


def codigos_recuperacao(n=8):
    """Códigos de uso único para entrar sem o celular (formato xxxx-xxxx)."""
    alfabeto = "abcdefghjkmnpqrstuvwxyz23456789"
    return ["".join(secrets.choice(alfabeto) for _ in range(4)) + "-" + "".join(secrets.choice(alfabeto) for _ in range(4))
            for _ in range(n)]


def hash_recuperacao(c):
    return hashlib.sha256(c.strip().lower().replace(" ", "").encode()).hexdigest()
