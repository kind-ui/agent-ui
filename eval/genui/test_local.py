import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from jsonschema import ValidationError

from local import load_samples, score_completion

DATASET = Path(__file__).with_name("samples.yaml")


class LocalEvalTest(unittest.TestCase):
    def test_explicit_file_loads_only_our_samples(self):
        samples = load_samples(DATASET)
        self.assertEqual(len(samples), 48)
        self.assertEqual(samples[0].metadata["tags"], ["comparison"])
        self.assertEqual(samples[-1].metadata["assertions"], {"expect_no_ui": True})
        self.assertTrue(
            all(Path(spec["path"]).is_file() for spec in samples[0].metadata["catalog_specs"])
        )
        with self.assertRaises(FileNotFoundError):
            load_samples(DATASET.with_name("missing.yaml"))

    def test_missing_and_malformed_fields_fail_upstream_schema_validation(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "invalid.yaml"
            entry = """- name: example
  description: Test an explicit file.
  catalog: catalog.json
  messages:
    - role: user
      content: Compare the options.
"""
            path.write_text(entry.replace("      content: Compare the options.\n", ""), encoding="utf-8")
            with self.assertRaises(ValidationError) as missing:
                load_samples(path)
            self.assertEqual(list(missing.exception.path), [0, "messages", 0])
            self.assertIn(
                ("User Message", "'content' is a required property"),
                [(item.schema.get("title"), item.message) for item in missing.exception.context],
            )

            path.write_text(entry + '  assertions: {expect_no_ui: "yes"}\n', encoding="utf-8")
            with self.assertRaises(ValidationError) as malformed:
                load_samples(path)
            self.assertEqual(list(malformed.exception.path), [0, "assertions", "expect_no_ui"])
            self.assertEqual(malformed.exception.validator, "type")

    def test_assertions_only_run_after_the_shipping_stream_accepts_the_answer(self):
        sample = next(s for s in load_samples(DATASET) if s.metadata["name"] == "room-bookings")
        completion = """<a2ui>
surface("rooms")
root = Table(_, [{key: "name", label: "Room"}, {key: "bookings", label: "Bookings", type: "number"}], [{name: "Cedar Hall", bookings: 41}, {name: "Juniper Room", bookings: 36}, {name: "Maple Studio", bookings: 29}, {name: "Alder Loft", bookings: 18}])
</a2ui>"""
        valid = score_completion(sample, completion)
        self.assertIsNone(valid["stage1_error"])
        self.assertEqual(valid["stage2_failures"], [])

        wrong = score_completion(
            sample, completion.replace('name: "Cedar Hall"', 'name: "Elm Room", note: "Cedar Hall"')
        )
        self.assertIsNone(wrong["stage1_error"])
        self.assertEqual(wrong["stage2_failures"], ["Missing required data values: Cedar Hall"])

        rejected = score_completion(sample, '<a2ui>\nsurface("rooms")\nroot = Text()\n</a2ui>')
        self.assertRegex(rejected["stage1_error"], r"(?i)text")
        self.assertIsNone(rejected["stage2_failures"])
