"""Train and evaluate the small continuation ranker. Requires the beam build."""

import argparse
import csv
import json
import math
import pathlib
import statistics as st
import subprocess

HERE = pathlib.Path(__file__).resolve().parent
GRID = [0.00001, 0.001, 0.01, 0.1, 1, 10]


def generate(path, start, count):
    if not path.exists():
        with path.open("x") as out:
            subprocess.run(
                ["node", str(HERE / "rank.cjs"), str(start), str(count)], stdout=out, check=True
            )
    groups = []
    scores = {}
    n = 0
    fields = None
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if "fields" in r:
            assert fields is None
            fields = r["fields"]
        elif "examples" in r:
            n += 1
            assert r["turn"] > 10 and (r["turn"] - 10) % 8 == 0
            if r["examples"]:
                assert fields and len({a[0] for a in r["examples"]}) >= 2
                assert all(len(x) == len(fields) + 2 for x in r["examples"])
                groups.append(r["examples"])
        else:
            scores[r["scenario"], r["seed"]] = r["locks"]
    assert set(scores) == {
        (s, seed) for seed in range(start, start + count) for s in ("surge", "irregular")
    }
    assert sum(max(0, (v - 10) // 8) for v in scores.values()) == n
    return fields, n, groups


def normal_equations(groups):
    """Group centering removes a constant for each decision before regression."""
    d = len(groups[0][0]) - 2
    matrix = [[0.0] * (d + 1) for _ in range(d)]
    for group in groups:
        means = list(map(st.fmean, zip(*(row[1:] for row in group))))
        for row in group:
            y, *x = (v - m for v, m in zip(row[1:], means))
            for i, a in enumerate(x):
                if not a:
                    continue
                for j in range(i, d):
                    matrix[i][j] += a * x[j]
                matrix[i][-1] += a * y
    for i in range(d):
        for j in range(i):
            matrix[i][j] = matrix[j][i]
    return matrix


def solve(matrix, alpha):
    """Ridge scaled by each column's sum of squares. Pivot before elimination."""
    mat = [row.copy() for row in matrix]
    n = len(mat)
    for i in range(n):
        mat[i][i] += max(mat[i][i], 1) * alpha
    for i in range(n):
        k = max(range(i, n), key=lambda j: abs(mat[j][i]))
        mat[i], mat[k] = mat[k], mat[i]
        pivot = mat[i][i]
        assert abs(pivot) > 1e-12
        mat[i] = [v / pivot for v in mat[i]]
        for j in range(n):
            if i == j:
                continue
            diff = mat[j][i]
            mat[j] = [a - diff * b for a, b in zip(mat[j], mat[i])]
    return [row[-1] for row in mat]


def metrics(groups, weights):
    regrets = []
    for group in groups:
        best = min(a[1] for a in group)
        choice = (
            min(group, key=lambda a: sum(w * x for w, x in zip(weights, a[2:]))) if weights else group[0]
        )
        cost = min(a[1] for a in group if a[0] == choice[0])
        regrets.append(cost - best)
    return dict(agreement=regrets.count(0) / len(regrets), excessCost=st.fmean(regrets))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dest", type=pathlib.Path)
    parser.add_argument(
        "--input", type=pathlib.Path, help="Reuse fixed, pre-generated training and validation data"
    )
    args = parser.parse_args()
    dest = args.dest
    dest.mkdir(parents=True, exist_ok=False)
    source = args.input or dest
    fields, nt, train = generate(source / "train.jsonl", 30001, 64)
    names, nv, val = generate(source / "val.jsonl", 31001, 32)
    assert names == fields
    matrix = normal_equations(train)
    rows = []

    def assess(stage, n, groups, alpha, w):
        row = dict(stage=stage, decisions=n, eligible=len(groups), alpha=alpha, **metrics(groups, w))
        rows.append(row)
        return row["excessCost"]

    assess("train", nt, train, "base", None)
    assess("validation", nv, val, "base", None)
    best = math.inf
    model = None
    for alpha in GRID:
        w = solve(matrix, alpha)
        loss = assess("validation", nv, val, alpha, w)
        if loss < best:
            best = loss
            model = {"fields": fields, "weights": w, "alpha": alpha}
    (dest / "ranker.json").write_text(json.dumps(model, indent=2) + "\n")
    print("Selected ridge", model["alpha"], flush=True)
    assess("train", nt, train, model["alpha"], model["weights"])
    names, n, held = generate(dest / "held.jsonl", 32001, 32)
    assert names == fields
    assess("test", n, held, "base", None)
    assess("test", n, held, model["alpha"], model["weights"])
    with (dest / "ranking.csv").open("x", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(rows[-2:], flush=True)


if __name__ == "__main__":
    main()
