from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def decrypt_value(ciphertext_hex: str | bytes, key: bytes) -> str:
    """Decrypt an AES-256-GCM encrypted value. Nonce is the first 12 bytes."""
    raw = bytes.fromhex(ciphertext_hex) if isinstance(ciphertext_hex, str) else ciphertext_hex
    nonce = raw[:12]
    ct = raw[12:]
    return AESGCM(key).decrypt(nonce, ct, None).decode()
