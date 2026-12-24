import json
import subprocess
from pathlib import Path

from a2ui_eval.dataset import load_a2ui_dataset
from a2ui_eval.scorers import evaluate_stage2_assertions

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def load_samples(dataset_file: Path):
    samples = load_a2ui_dataset(
        file_path=dataset_file.resolve(strict=True), version="1.0", format_name="express"
    )
    for sample in samples:
        metadata = sample.metadata
        metadata["catalog"] = str(ROOT / metadata["catalog"])
        for catalog in metadata["catalog_specs"]:
            catalog["path"] = str(ROOT / catalog["path"])
    return samples


def _assertion_messages(messages):
    # The generic scorer reads "value", not cells keyed by a Table's columns.
    for message in messages:
        for operation in ("createSurface", "updateComponents"):
            payload = message.get(operation)
            if payload is None or "components" not in payload:
                continue
            components = []
            for component in payload["components"]:
                rows = component.get("rows")
                if component["component"] == "Table" and isinstance(rows, list):
                    keys = [column["key"] for column in component["columns"]]
                    component = {
                        **component,
                        "rows": [[{"value": row.get(key)} for key in keys] for row in rows],
                    }
                components.append(component)
            message = {**message, operation: {**payload, "components": components}}
        yield message


def score_completion(sample, completion: str):
    assertions = sample.metadata["assertions"]
    command = ["node", str(HERE / "compile.mjs")]
    if assertions.get("expect_no_ui"):
        command.append("--expect-no-ui")
    result = subprocess.run(
        command, input=completion, capture_output=True, encoding="utf-8", check=True, timeout=10
    )
    compiled = json.loads(result.stdout)
    return {
        "stage1_error": compiled["error"],
        "has_surface": compiled["hasSurface"],
        "stage2_failures": (
            evaluate_stage2_assertions(list(_assertion_messages(compiled["messages"])), assertions)
            if compiled["error"] is None
            else None
        ),
    }
