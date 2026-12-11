export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type UserRole = 'candidate' | 'employer'
export type PortfolioKind = 'achievement' | 'project' | 'idea'

export type ProfileRow = {
  id: string
  role: UserRole
  full_name: string
  city: string
  headline: string
  bio: string
  education: string
  skills: string[]
  resume_path: string | null
  resume_filename: string | null
  is_public: boolean
  created_at: string
  updated_at: string
}

export type OrganizationRow = {
  id: string
  owner_id: string
  name: string
  website: string
  verified_at: string | null
  created_at: string
}

export type JobRow = {
  id: string
  organization_id: string
  created_by: string
  title: string
  location: string
  employment_type: string
  salary_min: number | null
  salary_max: number | null
  salary_period: 'year' | 'month' | null
  description: string
  challenge_title: string
  challenge_prompt: string
  challenge_rubric: Json
  status: 'draft' | 'published' | 'closed'
  created_at: string
}

export type PortfolioItemRow = {
  id: string
  profile_id: string
  kind: PortfolioKind
  title: string
  description: string
  url: string
  file_path: string | null
  file_name: string | null
  created_at: string
}

export type ActivityPostCategory = 'achievement' | 'project' | 'skill' | 'update'

export type SocialFeedRow = {
  id: string
  author_id: string
  category: ActivityPostCategory
  content: string
  link: string
  media_path: string | null
  media_type: string | null
  media_name: string | null
  created_at: string
  author_name: string
  author_headline: string
  author_role: UserRole
  like_count: number
  comment_count: number
  viewer_liked: boolean
}

export type SocialCommentRow = {
  id: string
  post_id: string
  author_id: string
  content: string
  created_at: string
  author_name: string
  author_role: UserRole
}

export type PublicCandidateDirectoryRow = Pick<ProfileRow, 'id' | 'full_name' | 'city' | 'headline' | 'bio' | 'education' | 'skills'>

export type SubmissionRow = {
  id: string
  job_id: string
  blind_code: string
  response_text: string
  score: number | null
  rubric_scores: Json
  review_note: string
  shortlisted: boolean
  ai_score: number | null
  ai_rubric_scores: Json
  ai_feedback: string
  ai_model: string | null
  ai_scored_at: string | null
  submitted_at: string
  reviewed_at: string | null
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: Pick<ProfileRow, 'id' | 'role' | 'full_name'> & Partial<ProfileRow>
        Update: Partial<ProfileRow>
        Relationships: []
      }
      organizations: {
        Row: OrganizationRow
        Insert: Pick<OrganizationRow, 'owner_id' | 'name'> & Partial<OrganizationRow>
        Update: Partial<OrganizationRow>
        Relationships: []
      }
      jobs: {
        Row: JobRow
        Insert: Omit<JobRow, 'id' | 'created_at'> & Partial<Pick<JobRow, 'id' | 'created_at'>>
        Update: Partial<JobRow>
        Relationships: []
      }
      portfolio_items: {
        Row: PortfolioItemRow
        Insert: Omit<PortfolioItemRow, 'id' | 'created_at'> & Partial<Pick<PortfolioItemRow, 'id' | 'created_at'>>
        Update: Partial<PortfolioItemRow>
        Relationships: []
      }
      activity_posts: {
        Row: Omit<SocialFeedRow, 'author_name' | 'author_headline' | 'author_role' | 'like_count' | 'comment_count' | 'viewer_liked'>
        Insert: {
          author_id: string
          category: ActivityPostCategory
          content: string
          link?: string
          media_path?: string | null
          media_type?: string | null
          media_name?: string | null
        }
        Update: never
        Relationships: []
      }
      activity_post_likes: {
        Row: { post_id: string; user_id: string; created_at: string }
        Insert: { post_id: string; user_id: string }
        Update: never
        Relationships: []
      }
      activity_post_comments: {
        Row: { id: string; post_id: string; author_id: string; content: string; created_at: string }
        Insert: { post_id: string; author_id: string; content: string }
        Update: never
        Relationships: []
      }
      challenge_submissions: {
        Row: SubmissionRow
        Insert: never
        Update: never
        Relationships: []
      }
      submission_identities: {
        Row: { submission_id: string; candidate_id: string; job_id: string; created_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
      revealed_submission_identities: {
        Row: { submission_id: string; candidate_id: string; revealed_by: string; revealed_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: {
      candidate_directory: {
        Row: Pick<ProfileRow, 'id' | 'full_name' | 'city' | 'headline' | 'bio' | 'education' | 'skills' | 'resume_path' | 'resume_filename'> & { blind_code: string }
        Relationships: []
      }
      public_candidate_directory: {
        Row: PublicCandidateDirectoryRow
        Relationships: []
      }
      social_feed: {
        Row: SocialFeedRow
        Relationships: []
      }
      social_post_comments: {
        Row: SocialCommentRow
        Relationships: []
      }
    }
    Functions: {
      submit_challenge: {
        Args: { p_job_id: string; p_response_text: string }
        Returns: string
      }
      review_submission: {
        Args: {
          p_submission_id: string
          p_score: number
          p_rubric_scores: Json
          p_review_note: string
          p_shortlisted: boolean
        }
        Returns: undefined
      }
      reveal_submission_identity: {
        Args: { p_submission_id: string }
        Returns: Json
      }
      employer_can_discover_candidate: {
        Args: { p_candidate_id: string }
        Returns: boolean
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
