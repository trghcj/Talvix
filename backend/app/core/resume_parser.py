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

MAX_EXPERIENCE_CHARS = 5000  # matches CandidateUpdate.experience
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


BULLET_RE = re.compile(r"^\s*(?:[•▪●◦‣⁃➢✓✔*>\-–—]+|\d{1,2}[.)])\s+")
_MONTH = r"(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*|\d{1,2}\s*/\s*)"
DATE_RANGE_RE = re.compile(
    rf"{_MONTH}?(?:19|20)\d{{2}}\s*(?:-|–|—|to)\s*(?:{_MONTH}?(?:19|20)\d{{2}}|present|current|now|till date)",
    re.IGNORECASE,
)
_SENTENCE_END = (".", "!", "?", ";")


def _is_header(line: str) -> bool:
    """A job/role line: short, not a sentence, often carrying a company or dates."""
    words = line.split()
    if DATE_RANGE_RE.search(line) and len(words) <= 16:
        return True
    return len(words) <= 8 and not line.endswith(_SENTENCE_END) and line[:1].isupper()


def format_experience(lines: List[str]) -> Optional[str]:
    """Rebuilds the experience section from PDF lines.

    PDF text extraction breaks every visual line and usually drops bullet glyphs,
    so wrapped sentences are rejoined, short title lines become entry headings and
    sentences become "• " bullet points. Returns one line per heading/bullet.
    """
    items: List[List[str]] = []  # [kind, text] with kind "h" (heading) or "b" (bullet)
    for raw in lines:
        line = " ".join(raw.split())
        if not line:
            continue
        bullet = BULLET_RE.match(line)
        if bullet:
            text = line[bullet.end():]
            # Some templates put a glyph before the role line too; dates give it away.
            kind = "h" if DATE_RANGE_RE.search(text) and _is_header(text) else "b"
            items.append([kind, text])
            continue
        prev = items[-1] if items else None
        looks_like_title = bool(DATE_RANGE_RE.search(line)) or " | " in line
        continues = prev is not None and (
            line[:1].islower()
            or (prev[0] == "b" and not prev[1].endswith(_SENTENCE_END) and not looks_like_title)
        )
        if continues:
            if prev[0] == "h" and not DATE_RANGE_RE.search(prev[1]):
                prev[0] = "b"  # a "title" that wraps into lowercase text was a sentence
            prev[1] = f"{prev[1]} {line}"
        elif DATE_RANGE_RE.fullmatch(line) and prev is not None and prev[0] == "h":
            prev[1] = f"{prev[1]} – {line}"  # dates on their own line belong to the title
        elif _is_header(line):
            items.append(["h", line])
        else:
            items.append(["b", line])

    out: List[str] = []
    total = 0
    for kind, text in items:
        entry = text if kind == "h" else f"• {text}"
        if total + len(entry) + 1 > MAX_EXPERIENCE_CHARS:
            break  # cut at an entry boundary, never mid-word
        out.append(entry)
        total += len(entry) + 1
    return "\n".join(out) or None


def parse_resume_text(text: str) -> ParsedResume:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    sections = split_sections(lines)

    experience = format_experience(sections.get("experience", []))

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
