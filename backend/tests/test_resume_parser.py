import unittest

from app.core.resume_parser import (
    MAX_EXPERIENCE_CHARS,
    ResumeParseError,
    extract_text,
    format_experience,
    merge_skills,
    parse_resume_text,
)

SAMPLE = """Alex Sharma
+91-9876543210 alex.sharma@example.com LinkedIn GitHub
Summary
Backend developer with 2 years of experience building APIs.
Education
Delhi Technological University, Delhi
B.Tech - Computer Science 2021 - 2025
Professional Experience
Acme Corp - Software Engineering Intern 05/2024 - Present
Built REST services in FastAPI and PostgreSQL, deployed with Docker on AWS.
Projects
Revenue dashboard in React and Node.js
Technical Skills
Languages: Python, JavaScript, C++, Go
Tools: Git, Kubernetes
"""


class ParseResumeTextTests(unittest.TestCase):
    def setUp(self):
        self.parsed = parse_resume_text(SAMPLE)

    def test_education_comes_from_education_section(self):
        self.assertEqual(self.parsed.education, "Delhi Technological University, Delhi")

    def test_experience_is_the_experience_section_not_the_summary(self):
        self.assertTrue(self.parsed.experience.startswith("Acme Corp"))
        self.assertIn("FastAPI", self.parsed.experience)
        self.assertNotIn("Revenue dashboard", self.parsed.experience)  # stops at "Projects"
        self.assertNotIn("2 years of experience", self.parsed.experience)

    def test_skills_use_word_boundaries_and_canonical_names(self):
        skills = self.parsed.skills
        for expected in ["Python", "JavaScript", "C++", "FastAPI", "PostgreSQL", "Docker",
                         "AWS", "React", "Node.js", "Git", "Kubernetes", "Go"]:
            self.assertIn(expected, skills)
        self.assertNotIn("REST", skills)  # "rest" is an ordinary word outside a Skills section
        self.assertNotIn("Java", skills)  # only "JavaScript" appears
        self.assertNotIn("Vue", skills)   # "Revenue" must not match

    def test_ambiguous_short_skills_need_a_skills_section(self):
        parsed = parse_resume_text("Jane\nSummary\nI like to go hiking and C what happens.\n")
        self.assertNotIn("Go", parsed.skills)
        self.assertNotIn("C", parsed.skills)

    def test_phone_is_extracted_but_date_ranges_are_not(self):
        self.assertEqual(self.parsed.phone, "+91-9876543210")
        self.assertIsNone(parse_resume_text("Name\n2019 - 2023\n").phone)

    def test_education_falls_back_to_keyword_search(self):
        parsed = parse_resume_text("Sam\nStudied at Stanford University\nLikes chess\n")
        self.assertEqual(parsed.education, "Studied at Stanford University")

    def test_empty_text(self):
        parsed = parse_resume_text("")
        self.assertEqual(parsed.skills, [])
        self.assertIsNone(parsed.education)
        self.assertIsNone(parsed.experience)


class MergeSkillsTests(unittest.TestCase):
    def test_keeps_existing_and_adds_new_without_duplicates(self):
        self.assertEqual(merge_skills("python, Leadership", ["Python", "Docker"]),
                         "python, Leadership, Docker")

    def test_handles_empty(self):
        self.assertIsNone(merge_skills(None, []))
        self.assertEqual(merge_skills("", ["SQL"]), "SQL")


class ExtractTextTests(unittest.TestCase):
    def test_invalid_pdf_raises_parse_error(self):
        with self.assertRaises(ResumeParseError):
            extract_text(b"%PDF-1.4 not really a pdf")


class FormatExperienceTests(unittest.TestCase):
    def test_rejoins_wrapped_lines_when_bullet_glyphs_were_dropped(self):
        lines = [
            "Intern, Airports Authority of India (AAI)",
            "Developed and maintained the Airport Authority Linkage App, a Flutter-based",
            "system integrating backend and frontend modules for streamlined airport data",
            "management.",
            "Designed and implemented data extraction pipelines to collect structured and",
            "unstructured data from multiple sources.",
        ]
        self.assertEqual(format_experience(lines).split("\n"), [
            "Intern, Airports Authority of India (AAI)",
            "• Developed and maintained the Airport Authority Linkage App, a Flutter-based "
            "system integrating backend and frontend modules for streamlined airport data management.",
            "• Designed and implemented data extraction pipelines to collect structured and "
            "unstructured data from multiple sources.",
        ])

    def test_titles_with_dates_start_new_entries(self):
        lines = [
            "Pragmys | Technical Intern 08/2026 - Present",
            "• Built the Chrome extension",
            "• Led migration to Docker",
            "• Innoviti Solutions | Technical Intern 05/2026 - 07/2026",
            "• Built Flutter pages and",
            "Go services.",
        ]
        self.assertEqual(format_experience(lines).split("\n"), [
            "Pragmys | Technical Intern 08/2026 - Present",
            "• Built the Chrome extension",
            "• Led migration to Docker",
            "Innoviti Solutions | Technical Intern 05/2026 - 07/2026",
            "• Built Flutter pages and Go services.",
        ])

    def test_dates_on_their_own_line_join_the_title(self):
        self.assertEqual(
            format_experience(["Software Engineer, Acme Corp", "Jan 2023 - Present", "- Wrote tests"]),
            "Software Engineer, Acme Corp – Jan 2023 - Present\n• Wrote tests",
        )

    def test_long_sections_are_cut_between_entries_not_mid_word(self):
        lines = ["Acme | Engineer 2020 - 2024"] + [f"• Shipped feature number {i}." for i in range(400)]
        result = format_experience(lines)
        self.assertLessEqual(len(result), MAX_EXPERIENCE_CHARS)
        self.assertTrue(result.endswith("."))


if __name__ == "__main__":
    unittest.main()
