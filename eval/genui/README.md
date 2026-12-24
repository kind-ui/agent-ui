# Offline GenUI eval

`samples.yaml` contains 48 original, synthetic tasks: 36 where the reader needs to scan or act, and 12 read-once tasks that expect no UI. Every sample uses the basic and Kind v1.0 catalogs. The names and figures are fictional; the file contains no collected conversations or private data.

From the repository root, build the package and run the offline checks:

```sh
npm run build
node --test packages/agent-ui/tests/core/genui-eval.test.mjs

# UPSTREAM is a local checkout at 1ff5fdafe9b0d2d8ea310ef5e7ebc7742e12bd9d.
UV_PROJECT_ENVIRONMENT="$G6_VENV" uv sync --project "$UPSTREAM" --package a2ui-eval --frozen --python 3.13
PYTHONPATH="$UPSTREAM/eval" PYTHONDONTWRITEBYTECODE=1 \
  "$G6_VENV/bin/python" -m unittest discover -s eval/genui
```

Set `UPSTREAM` and `G6_VENV` to absolute paths; use a separate Python environment for `G6_VENV`. The adapter's `load_samples(path)` loads only the named dataset. `score_completion(sample, text)` takes an already recorded inline response. It runs the shipping server transform for schema and integrity checks, then runs the upstream deterministic assertions only if the transform accepts the answer. It reports surface emission separately from rejection. These assertions check selected facts and components, not answer quality or usefulness. Neither check generates responses, renders UI, calls a judge, or reports eval gate results.
