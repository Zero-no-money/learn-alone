import json
import tempfile
import unittest
from pathlib import Path

from backend.validator import validate_all_courses
from scripts.install_plugin import install_plugin

ROOT_DIR = Path(__file__).resolve().parent.parent


class TestInstallPluginAndSampleCourse(unittest.TestCase):
    def test_install_plugin_copies_manifest_and_skills_and_is_idempotent(self):
        source = ROOT_DIR / "plugin" / "uet-study-compiler"
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "uet-study-compiler"
            (target / "stale.txt").parent.mkdir(parents=True, exist_ok=True)
            (target / "stale.txt").write_text("old", encoding="utf-8")

            install_plugin(source, target)
            install_plugin(source, target)

            self.assertFalse((target / "stale.txt").exists())
            manifest = json.loads((target / "plugin.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["name"], "uet-study-compiler")
            self.assertTrue((target / "skills" / "uet-study-compiler" / "SKILL.md").is_file())
            self.assertTrue(
                (target / "skills" / "uet-study-compiler" / "references" / "uet-cs-catalog.md").is_file()
            )
            self.assertTrue(
                (target / "skills" / "uet-study-compiler" / "references" / "content-schema.md").is_file()
            )

    def test_bundled_sample_course_passes_validator(self):
        results = validate_all_courses(ROOT_DIR / "content" / "courses")
        self.assertTrue(results)
        for course_id, errors in results.items():
            self.assertEqual(errors, [], f"Validation errors in {course_id}: {errors}")


if __name__ == "__main__":
    unittest.main()
