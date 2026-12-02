import hashlib
import os
import re
import numpy as np
from PIL import Image

EMBEDDING_DIM = 512
_CLIP_MODEL = None
_MODEL_VERSION = None


def _use_clip():
    return os.environ.get("USE_CLIP", "false").lower() == "true"


def get_model_version():
    global _MODEL_VERSION
    if _MODEL_VERSION is None:
        _MODEL_VERSION = "clip-ViT-B-32" if _use_clip() else "campusfind-lite-512-v1"
    return _MODEL_VERSION


def _get_clip_model():
    global _CLIP_MODEL
    if _CLIP_MODEL is None:
        from sentence_transformers import SentenceTransformer
        _CLIP_MODEL = SentenceTransformer("clip-ViT-B-32", device="cpu")
    return _CLIP_MODEL


# Semantic synonym/concept expansion for the lightweight offline multimodal encoder
_CONCEPT_GROUPS = {
    "bottle": ["bottle", "flask", "thermos", "tumbler", "hydroflask", "canteen", "water"],
    "blue": ["blue", "navy", "azure", "cobalt", "indigo", "cyan", "teal"],
    "red": ["red", "crimson", "maroon", "scarlet", "burgundy"],
    "black": ["black", "dark", "charcoal", "ebony", "matte"],
    "white": ["white", "silver", "grey", "gray", "metallic", "steel", "stainless"],
    "green": ["green", "olive", "emerald", "lime"],
    "yellow": ["yellow", "gold", "amber"],
    "bag": ["bag", "backpack", "rucksack", "tote", "satchel", "pouch", "purse"],
    "laptop": ["laptop", "macbook", "notebook", "computer", "ultrabook", "charger"],
    "phone": ["phone", "iphone", "smartphone", "mobile", "android", "pixel", "samsung"],
    "keys": ["key", "keys", "keychain", "lanyard", "fob"],
    "wallet": ["wallet", "cardholder", "id", "card", "cash", "leather"],
    "headphones": ["headphones", "earbuds", "airpods", "earphones", "headset"],
    "glasses": ["glasses", "sunglasses", "spectacles", "frames", "case"],
    "book": ["book", "textbook", "notebook", "journal", "binder", "notes"],
    "umbrella": ["umbrella", "parasol"],
    "watch": ["watch", "smartwatch", "fitbit", "garmin", "applewatch"],
}

_TOKEN_TO_CONCEPTS = {}
for concept, words in _CONCEPT_GROUPS.items():
    for w in words:
        _TOKEN_TO_CONCEPTS.setdefault(w, []).append(concept)


def _hash_to_index(token: str, salt: str = "") -> int:
    digest = hashlib.sha256(f"{salt}:{token}".encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "big") % EMBEDDING_DIM


def _normalize(vec: np.ndarray) -> list[float]:
    norm = float(np.linalg.norm(vec))
    if norm > 1e-12:
        vec = vec / norm
    return vec.astype(float).tolist()


def embed_text(text: str) -> list[float]:
    if _use_clip():
        model = _get_clip_model()
        return model.encode(text, normalize_embeddings=True).tolist()

    vec = np.zeros(EMBEDDING_DIM, dtype=np.float32)
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    for tok in tokens:
        idx = _hash_to_index(tok, "tok")
        vec[idx] += 1.0
        # Add character trigrams for fuzzy morphology
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                tri_idx = _hash_to_index(tok[i : i + 3], "tri")
                vec[tri_idx] += 0.35
        # Add shared concept buckets so "flask" and "bottle" align in vector space
        for concept in _TOKEN_TO_CONCEPTS.get(tok, []):
            c_idx = _hash_to_index(concept, "concept")
            vec[c_idx] += 1.8
    return _normalize(vec)


def embed_image(path: str) -> list[float]:
    if _use_clip():
        model = _get_clip_model()
        with Image.open(path) as img:
            return model.encode(img.convert("RGB"), normalize_embeddings=True).tolist()

    vec = np.zeros(EMBEDDING_DIM, dtype=np.float32)
    with Image.open(path) as img:
        rgb = img.convert("RGB").resize((64, 64))
        arr = np.asarray(rgb, dtype=np.float32) / 255.0

    # Color channel averages & dominant color concept alignment
    mean_rgb = arr.mean(axis=(0, 1))
    r, g, b = float(mean_rgb[0]), float(mean_rgb[1]), float(mean_rgb[2])
    if b > r + 0.12 and b > g + 0.05:
        vec[_hash_to_index("blue", "concept")] += 2.0
    elif r > g + 0.12 and r > b + 0.12:
        vec[_hash_to_index("red", "concept")] += 2.0
    elif g > r + 0.10 and g > b + 0.08:
        vec[_hash_to_index("green", "concept")] += 2.0
    elif r < 0.25 and g < 0.25 and b < 0.25:
        vec[_hash_to_index("black", "concept")] += 2.0
    elif r > 0.72 and g > 0.72 and b > 0.72:
        vec[_hash_to_index("white", "concept")] += 2.0

    # 8x8 spatial-color histogram into dedicated visual dimensions
    hist_r, _ = np.histogram(arr[:, :, 0], bins=16, range=(0, 1))
    hist_g, _ = np.histogram(arr[:, :, 1], bins=16, range=(0, 1))
    hist_b, _ = np.histogram(arr[:, :, 2], bins=16, range=(0, 1))
    features = np.concatenate([hist_r, hist_g, hist_b]).astype(np.float32)
    if features.sum() > 0:
        features /= features.sum()
    for i, val in enumerate(features):
        vec[(i * 7 + 13) % EMBEDDING_DIM] += float(val) * 3.0

    # Edge energy / aspect texture signature
    gx = np.abs(np.diff(arr.mean(axis=2), axis=1)).mean()
    gy = np.abs(np.diff(arr.mean(axis=2), axis=0)).mean()
    vec[_hash_to_index("edge_x", "vis")] += float(gx) * 2.0
    vec[_hash_to_index("edge_y", "vis")] += float(gy) * 2.0

    return _normalize(vec)
