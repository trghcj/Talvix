// Shapes of the objects the Talvix API returns (see backend/app/schemas/schemas.py).

export interface DbUser {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  is_super_admin?: boolean;
  created_at: string;
}

export interface Organization {
  id: number;
  name: string;
  logo_url?: string | null;
  website_url?: string | null;
  industry?: string | null;
  company_size?: string | null;
  headquarters?: string | null;
  invite_code?: string | null;
  owner_id?: number;
  created_at?: string;
}

export type OrgRole = 'owner' | 'admin' | 'recruiter';

export interface Membership {
  id: number;
  organization_id: number;
  user_id: number;
  role: OrgRole | string;
  created_at: string;
  organization: Organization;
}

export interface Job {
  id: number;
  organization_id: number;
  title: string;
  description: string;
  department?: string | null;
  location?: string | null;
  employment_type?: string | null;
  work_mode?: string | null;
  experience_required?: string | null;
  job_level?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  currency?: string | null;
  openings?: number;
  skills_required?: string | null;
  jd_pdf_url?: string | null;
  application_deadline?: string | null;
  job_category?: string | null;
  status: 'Draft' | 'Open' | 'Closed' | 'Deleted' | string;
  created_at: string;
  organization?: Organization | null;
}

export interface Candidate {
  id: number;
  user_id: number;
  phone?: string | null;
  education?: string | null;
  skills?: string | null;
  experience?: string | null;
  resume_url?: string | null;
  profile_picture_url?: string | null;
  user?: DbUser | null;
}

export interface Interview {
  id: number;
  application_id: number;
  date?: string | null;
  mode?: string | null;
  meet_link?: string | null;
  duration?: number | null;
  feedback?: string | null;
  status: string;
}

export interface Scorecard {
  id: number;
  application_id: number;
  interviewer_name: string;
  communication_score: number;
  technical_score: number;
  culture_score: number;
  comments?: string | null;
  created_at: string;
}

export interface Application {
  id: number;
  job_id: number;
  candidate_id: number;
  status: string;
  current_stage?: string | null;
  applied_at: string;
  interview_date?: string | null;
  feedback?: string | null;
  notes?: string | null;
  resume_snapshot_url?: string | null;
  candidate_score?: number | null;
  offer_letter_url?: string | null;
  interview?: Interview | null;
  job?: Job | null;
  scorecards?: Scorecard[];
  candidate?: Candidate | null;
}

/** Reads FastAPI's `detail` from an axios error, joining validation errors into one line. */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => `${d.loc?.[d.loc.length - 1] ?? 'field'}: ${d.msg}`)
      .join('; ');
  }
  return fallback;
};
