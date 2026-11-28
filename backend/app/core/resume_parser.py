"""Heuristic resume parser.

Extracts text from a PDF and pulls out skills, education, experience and a
phone number. It works on section headers ("Education", "Work Experience",
...) rather than on the first occurrence of a word anywhere in the document,
so a summary line like "3 years of experience" does not get mistaken for the
experience section.
"""
import io
import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from pypdf import PdfReader

# Canonical skill name -> extra spellings to look for (canonical name is always searched).
SKILL_ALIASES: Dict[str, List[str]] = {
    "Python": [], "Java": [], "JavaScript": ["js"], "TypeScript": ["ts"],
    "C": [], "C++": ["cpp"], "C#": ["csharp"], "Go": ["golang"], "Rust": [],
    "Kotlin": [], "Swift": [], "Dart": [], "PHP": [], "Ruby": [], "Scala": [], "R": [],
    "SQL": [], "MySQL": [], "PostgreSQL": ["postgres"], "MongoDB": ["mongo"],
    "SQLite": [], "Redis": [], "Firebase": [], "Supabase": [],
    "React": ["react.js", "reactjs"], "React Native": [], "Next.js": ["nextjs"],
    "Angular": ["angularjs"], "Vue": ["vue.js", "vuejs"], "Svelte": [],
    "Node.js": ["nodejs", "node"], "Express": ["express.js", "expressjs"],
    "HTML": ["html5"], "CSS": ["css3"], "Tailwind CSS": ["tailwind", "tailwindcss"],
    "Redux": [], "GraphQL": [], "REST": ["rest api", "restful"],
    "Django": [], "Flask": [], "FastAPI": [], "Spring Boot": ["spring"],
    "Flutter": [], "Android": [], "iOS": [],
    "AWS": ["amazon web services"], "Azure": [], "GCP": ["google cloud"],
    "Docker": [], "Kubernetes": ["k8s"], "Terraform": [], "Linux": [],
    "Git": [], "GitHub Actions": [], "CI/CD": [], "Jenkins": [],
    "Machine Learning": ["ml"], "Deep Learning": [], "NLP": [],
    "TensorFlow": [], "PyTorch": [], "scikit-learn": ["sklearn"],
    "Pandas": [], "NumPy": [], "OpenCV": [], "LLM": ["llms"],
    "Power BI": [], "Tableau": [], "Excel": [], "Figma": [],
    "Data Structures": ["dsa"], "System Design": [],
}

# Very short aliases are only trusted inside an explicit Skills section,
# otherwise "R", "C", "Go", "ml" or "ts" match ordinary words.
_AMBIGUOUS = {"r", "c", "go", "js", "ts", "ml", "node", "spring", "express", "rest"}

SECTION_HEADERS: Dict[str, List[str]] = {
    "education": ["education", "academic background", "academics", "academic qualifications",
                  "educational qualifications", "qualifications", "academic details"],
    "experience": ["experience", "work experience", "professional experience", "employment",
                   "employment history", "work history", "internships", "internship",
                   "internship experience", "relevant experience"],
    "skills": ["skills", "technical skills", "core skills", "key skills", "skills & tools",
               "skills and tools", "tech stack", "technologies", "core competencies", "tools"],
    "other": ["projects", "personal projects", "academic projects", "certifications",
              "certificates", "achievements", "awards", "honors", "publications", "summary",
              "profile", "objective", "career objective", "about me", "interests", "hobbies",
              "languages", "extracurricular", "extra-curricular activities",
              "positions of responsibility", "leadership", "volunteering", "references",
              "coursework", "relevant coursework", "activities"],
}

_HEADER_LOOKUP = {h: section for section, headers in SECTION_HEADERS.items() for h in headers}

INSTITUTION_KEYWORDS = ("university", "college", "institute", "school", "academy",
                        "iit", "nit", "iiit", "b.tech", "btech", "b.e", "b.sc", "bsc",
                        "m.tech", "m.sc", "mba", "bachelor", "master", "degree", "ph.d")

PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}")

MAX_EXPERIENCE_CHARS = 2000
MAX_EDUCATION_CHARS = 255


class ResumeParseError(Exception):
    pass


@dataclass
class ParsedResume:
    text: str = ""
    skills: List[str] = field(default_factory=list)
    education: Optional[str] = None
    experience: Optional[str] = None
    phone: Optional[str] = None


def extract_text(pdf_bytes: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        if reader.is_encrypted:
            # Many "protected" resumes only have an owner password.
            reader.decrypt("")
        return "\n".join((page.extract_text() or "") for page in reader.pages)
    except Exception as e:  # pypdf raises a variety of errors for malformed files
        raise ResumeParseError("Could not read text from this PDF") from e


def _header_section(line: str) -> Optional[str]:
    cleaned = re.sub(r"[^a-z&\- ]", "", line.lower()).strip(" -&")
    if not cleaned or len(cleaned.split()) > 5:
        return None
    return _HEADER_LOOKUP.get(cleaned)


def split_sections(lines: List[str]) -> Dict[str, List[str]]:
    sections: Dict[str, List[str]] = {}
    current = None
    for line in lines:
        section = _header_section(line)
        if section:
            current = section
            sections.setdefault(section, [])
            continue
        if current:
            sections[current].append(line)
    return sections


def _skill_pattern(term: str) -> re.Pattern:
    # Word boundaries that still work for terms ending in symbols, e.g. "C++", "C#", "Node.js".
    return re.compile(r"(?<![\w+#.])" + re.escape(term.lower()) + r"(?![\w+#])")


_SKILL_PATTERNS = {
    canonical: [(_skill_pattern(t), t.lower() in _AMBIGUOUS) for t in [canonical, *aliases]]
    for canonical, aliases in SKILL_ALIASES.items()
}


def find_skills(full_text: str, skills_section: str) -> List[str]:
    full_lower = full_text.lower()
    section_lower = skills_section.lower()
    found = []
    for canonical, patterns in _SKILL_PATTERNS.items():
        for pattern, ambiguous in patterns:
            haystack = section_lower if ambiguous or canonical.lower() in _AMBIGUOUS else full_lower
            if haystack and pattern.search(haystack):
                found.append(canonical)
                break
    return found


def find_education(sections: Dict[str, List[str]], lines: List[str]) -> Optional[str]:
    edu_lines = sections.get("education", [])
    for line in edu_lines[:6]:
        if any(kw in line.lower() for kw in INSTITUTION_KEYWORDS):
            return line[:MAX_EDUCATION_CHARS]
    if edu_lines:
        return edu_lines[0][:MAX_EDUCATION_CHARS]
    for line in lines:
        lower = line.lower()
        if any(kw in lower for kw in ("university", "college", "institute")):
            return line[:MAX_EDUCATION_CHARS]
    return None


def find_phone(text: str) -> Optional[str]:
    for match in PHONE_RE.finditer(text):
        candidate = match.group().strip()
        digits = re.sub(r"\D", "", candidate)
        # Skip date ranges like 2019-2023 and other short numbers.
        if 10 <= len(digits) <= 15:
            return candidate
    return None


def parse_resume_text(text: str) -> ParsedResume:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    sections = split_sections(lines)

    experience_lines = sections.get("experience", [])
    experience = "\n".join(experience_lines)[:MAX_EXPERIENCE_CHARS] or None

    return ParsedResume(
        text=text,
        skills=find_skills(text, "\n".join(sections.get("skills", []))),
        education=find_education(sections, lines),
        experience=experience,
        phone=find_phone("\n".join(lines[:15])),  # contact details live at the top
    )


def parse_resume(pdf_bytes: bytes) -> ParsedResume:
    return parse_resume_text(extract_text(pdf_bytes))


def merge_skills(existing: Optional[str], parsed: List[str]) -> Optional[str]:
    """Add newly parsed skills to the ones the candidate already has, without duplicates."""
    current = [s.strip() for s in (existing or "").split(",") if s.strip()]
    seen = {s.lower() for s in current}
    for skill in parsed:
        if skill.lower() not in seen:
            current.append(skill)
            seen.add(skill.lower())
    return ", ".join(current) or None
