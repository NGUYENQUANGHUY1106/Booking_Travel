"""Train the local Booking Travel intent classifier and export a portable model."""
import hashlib
import json
import random
import re
import sys
import time
import unicodedata
from pathlib import Path

from sklearn import __version__ as sklearn_version
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
ARTIFACT = ROOT / "apps/booking-travel-be/src/modules/ai/travel-chat/intent-model.json"
EVIDENCE = ROOT / "docs/AI/evidence"
SEED = 42


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def norm(text):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text).lower()).strip()


def fold(text):
    return "".join(c for c in unicodedata.normalize("NFD", norm(text))
                   if unicodedata.category(c) != "Mn").replace("đ", "d")


def analyzer(text):
    text = " " + fold(text) + " "
    return [text[i:i+n] for n in range(2, 6) for i in range(len(text) - n + 1)]


def dataset():
    seeds = json.loads((HERE / "intents.json").read_text(encoding="utf-8"))
    groups = {"train": [], "validation": [], "test": []}
    seen = {}
    additional = json.loads((HERE / "intent-training-extra.json").read_text(encoding="utf-8"))
    for label, phrases in seeds.items():
        indexes = list(range(len(phrases)))
        random.Random(SEED).shuffle(indexes)
        for rank, index in enumerate(indexes + list(range(len(phrases), len(phrases) + len(additional[label])))):
            new = index >= len(phrases)
            split = "train" if rank < 8 else "validation" if rank < 10 else "test"
            if new:
                split = "train"
            original = additional[label][index - len(phrases)] if new else phrases[index]
            key = f"{label}-{index + 1:02}"
            variants = (original, fold(original), original + " nhé", "cho hỏi " + original,
                        fold(original).replace("khong", "ko") + "?", original + " ạ")
            for variant, text in enumerate(variants):
                normalized = norm(text)
                if normalized in seen:
                    assert seen[normalized] == (split, label), normalized
                    continue
                assert text and not re.search(r"@|\d{9,}", text)
                seen[normalized] = (split, label)
                groups[split].append(dict(id=f"{key}-{variant}", text=text, label=label,
                                          groupId=key, source="synthetic", language="vi",
                                          variant=variant, split=split))
    assert len({v["groupId"] for rows in groups.values() for v in rows}) == sum(
        len({v["groupId"] for v in rows}) for rows in groups.values())
    for split, rows in groups.items():
        assert set(row["label"] for row in rows) == set(seeds), split
    return groups


def main():
    start = time.perf_counter()
    rows = dataset()
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    data = "\n".join(encode(row) for part in rows.values() for row in part) + "\n"
    (HERE / "dataset.jsonl").write_bytes(data.encode("utf-8"))
    vectorizer = TfidfVectorizer(analyzer=analyzer, max_features=4500, sublinear_tf=True)
    x = {part: [row["text"] for row in values] for part, values in rows.items()}
    y = {part: [row["label"] for row in values] for part, values in rows.items()}
    train = vectorizer.fit_transform(x["train"])
    val = vectorizer.transform(x["validation"])
    test = vectorizer.transform(x["test"])
    candidates = []
    for c in (2, 8, 20):
        model = LogisticRegression(C=c, max_iter=900, random_state=SEED)
        model.fit(train, y["train"])
        report = classification_report(y["validation"], model.predict(val),
                                       output_dict=True, zero_division=0)
        candidates.append((report["macro avg"]["f1-score"], c, model))
    score, c, model = max(candidates, key=lambda item: item[0])
    labels = model.classes_.tolist()
    scores = model.predict_proba(test)
    val_probs = sorted((max(p) for p in model.predict_proba(val)), reverse=True)
    min_confidence = max(.12, min(.45, float(val_probs[int(len(val_probs)*.80)])))
    bundle = dict(version="btim-1", normalizer="nfkc-vi-fold", labels=labels,
                  vocabulary={term: int(index) for term, index in vectorizer.vocabulary_.items()}, idf=vectorizer.idf_.round(10).tolist(),
                  coef=model.coef_.round(10).tolist(), intercept=model.intercept_.round(10).tolist(),
                  minConfidence=min_confidence)
    ARTIFACT.write_bytes((encode(bundle) + "\n").encode("utf-8"))
    prediction = model.predict(test)
    summary = dict(seed=SEED, sklearn=sklearn_version, c=c, validationMacroF1=score,
                   splits={k: len(v) for k, v in rows.items()}, minConfidence=min_confidence,
                   elapsedSeconds=round(time.perf_counter() - start, 3),
                   datasetSha256=hashlib.sha256(data.encode()).hexdigest(),
                   artifactSha256=hashlib.sha256(ARTIFACT.read_bytes()).hexdigest(),
                   test=classification_report(y["test"], prediction, output_dict=True, zero_division=0),
                   labels=labels, confusionMatrix=confusion_matrix(y["test"], prediction, labels=labels).tolist())
    (EVIDENCE / "intent-metrics.json").write_bytes(json.dumps(summary, indent=2).encode())
    parity = [{"text": text, "probabilities": p.tolist()} for text, p in zip(x["test"], scores)]
    (EVIDENCE / "intent-parity.json").write_bytes(encode(parity).encode("utf-8"))
    print(json.dumps({key: summary[key] for key in ("splits", "artifactSha256", "elapsedSeconds")}))
    print("accuracy", summary["test"]["accuracy"], "macro F1", summary["test"]["macro avg"]["f1-score"])


if __name__ == "__main__":
    if "--validate" in sys.argv:
        print({part: len(rows) for part, rows in dataset().items()})
    else:
        main()
