# Hired! — a skills-first career network

Hired! is a two-sided hiring product for candidates and employers. Candidates build a profile, publish projects and achievements, upload a private résumé, and submit work for real role-specific challenges. Employers register a company, get verified, publish roles and challenges, review work against a shared rubric, and reveal applicant details only after saving a score.

## Stack

- React, TypeScript, Vite
- Supabase Auth for candidate and employer email/password accounts with email confirmation links
- Supabase Postgres with row-level security for profiles, companies, roles, portfolio items, and applications
- Private Supabase Storage buckets for PDF résumés, project evidence, and social post media

## Connect a Supabase project

The app intentionally does not fall back to fake data or local authentication. The public landing page remains available without a backend; the setup screen appears when someone opens login or registration.

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project API settings. A publishable/anon key is intended for browser use; **never** put a Supabase `service_role` or secret key in this app.
4. Optionally set `VITE_CONTACT_EMAIL` to a team inbox. The landing-page contact form prepares a message in the visitor's email app; it does not send or store messages itself.
5. In the Supabase SQL Editor, run the SQL migration files in `supabase/migrations` in filename order, starting with [`202612100001_initial.sql`](./supabase/migrations/202612100001_initial.sql). For an existing setup, run only migrations that have not already been applied, keeping this order: [`202612110001_social_network.sql`](./supabase/migrations/202612110001_social_network.sql), [`202612110002_social_media.sql`](./supabase/migrations/202612110002_social_media.sql), [`202612110003_network_search.sql`](./supabase/migrations/202612110003_network_search.sql), [`202612110004_job_salary_ranges.sql`](./supabase/migrations/202612110004_job_salary_ranges.sql), [`202612110005_ai_submission_scoring.sql`](./supabase/migrations/202612110005_ai_submission_scoring.sql), then [`202612110006_public_social_profiles.sql`](./supabase/migrations/202612110006_public_social_profiles.sql).
6. In Supabase Auth settings, enable email sign-ups and require email confirmation. Keep the **Confirm signup** email template configured to send its confirmation link, and configure allowed site URLs for local development and production. Supabase's built-in email service has strict sending limits; configure custom SMTP before inviting users outside your project team.
7. For AI submission scoring, link the Supabase CLI to this project, set `GEMINI_API_KEY` as a Supabase Edge Function secret, and deploy `score-submission`:

   ```sh
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_API_KEY
   supabase functions deploy score-submission
   ```

   The function uses the `gemini-4-hydrogen` model. The Gemini request contains only the challenge, rubric, and candidate's submitted work—not their name, profile, college, or résumé. Never add the Gemini key to `.env.local` or browser code.
8. Install dependencies and start the app. See [`requirements.txt`](./requirements.txt) for the Node.js version and notes for running from another device.

   ```sh
   npm ci
   npm run dev
   ```

9. Open the Vite URL and register either as a candidate or employer.

To access the development app from another device on the same trusted network, start Vite with `npm run dev -- --host 0.0.0.0`, then open `http://<computer-lan-ip>:5173` on that device. Add the LAN origin to Supabase Auth redirect settings if using sign-in or email confirmation.

## Deploy to GitHub Pages

The repository includes a GitHub Actions workflow at [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml). It builds and deploys the frontend whenever changes are pushed to `main`, or when manually started from the Actions tab.

1. In GitHub, open **Settings → Pages** and set the build and deployment source to **GitHub Actions**.
2. Open **Settings → Secrets and variables → Actions → Variables** and add:
   - `VITE_SUPABASE_URL`: your Supabase project URL.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: your Supabase publishable key. This key is intended for browser use; never use a service-role or secret key here.
   - `VITE_CONTACT_EMAIL` (optional): contact address shown by the landing-page contact flow.
3. Push changes to `main`, then check the **Actions** tab for deployment status and the published URL.
4. In Supabase Auth settings, add the GitHub Pages URL to the allowed site URLs and redirect URLs. Keep your local development URL there too if needed.

The workflow sets Vite's base path from the repository name, serves the app's client-side routes through a GitHub Pages fallback, and supports `username.github.io` repositories. GitHub Pages hosts only the frontend; Supabase database, authentication, storage, and Edge Functions remain hosted by Supabase. The Supabase migrations and `score-submission` Edge Function must already be deployed for those features to work.

## First company verification

New employer accounts can sign in immediately, but cannot post jobs or review candidate submissions until an administrator verifies the company. For a local pilot, run this statement in the Supabase SQL Editor after replacing the email:

```sql
update public.organizations
set verified_at = now()
where owner_id = (
  select id from auth.users where email = 'company@example.in'
);
```

In production, replace this manual step with an auditable verification process. Company users cannot set their own `verified_at`.

## Current product flows

### Candidate

1. Register with an email and password, then follow the confirmation link sent by email. Candidates sign in with their email and password.
2. Build a profile with skills, education, city, and an optional public-profile setting. Turning it on makes the profile, portfolio, résumé, and social posts visible to verified employers.
3. Add project, achievement, or idea entries with a link and/or an uploaded PDF, PNG, JPG, or ZIP (up to 10 MB); optionally upload a private PDF résumé (up to 5 MB).
4. Share text-and-link updates or attach one image/video (up to 15 MB) about achievements, projects, skills, or general progress in the Community feed. Signed-in candidates and verified employers can like and comment.
5. Search verified companies, roles, skills, and candidates who opted into a public profile.
6. Browse verified company profiles, review open roles and their challenges, and submit a response to apply.
7. Track the anonymous submission code and review status.

### Employer

1. Register with a company name, email, and password, then follow the confirmation link sent by email. Wait for company verification.
2. After verification, browse the Community feed, where you can like and comment on candidate updates.
3. Search verified companies and public candidate profiles. Public candidates' names and profiles link to dedicated profile pages.
4. Browse candidate profiles, including linked portfolio items, résumé, and social posts. Only candidates who opted into public profiles appear.
5. Publish a job with a required salary range in INR (annual or monthly), its own real-work challenge, and a shared weighted rubric.
6. Generate an AI score and evidence-based feedback for an anonymous submission. Its rubric suggestions prefill the review form and can be changed.
7. Review the work, save a human assessment and shortlist decision, then reveal a candidate's profile and request a short-lived résumé link.

The application-to-role flow uses separate submission and identity tables. Submission cards remain blind and the reveal function still checks that a human review and score exist before returning an applicant profile. Separately, a candidate who enables public-profile visibility can be identified by verified employers in search and Community before a submission is reviewed; this is an intentional trade-off and means blind assessment is not guaranteed for public candidates. Candidates can turn public-profile visibility off. Portfolio attachments and résumés for public profiles are available to verified employers; social posts display attached images/video inline and link to their authors' profiles.

The public landing page includes sample candidate, employer, and community perspectives that are explicitly labeled as illustrative, not real testimonials. Configure `VITE_CONTACT_EMAIL` to enable its contact form; form submission opens the visitor's email client and does not transmit messages directly.

The public app routes are `/` (landing page), `/login`, `/register`, `/candidate`, and `/employer`. Signed-in users can open company and public-candidate profiles at `/profile/company/<id>` and `/profile/candidate/<id>`. Employers can open a reviewed applicant profile at `/employer/candidate/<submission-id>`; the server-side reveal function still checks that the employer owns the reviewed submission. Candidate and employer workspace paths require a signed-in account of the matching role. Production hosting must rewrite these paths to `index.html` so the client app can restore each route on a direct visit.

## Validation

```sh
npm run build
npm run lint
```

The Supabase migration must be applied to a project before authentication and data workflows can be exercised end-to-end. No Supabase credentials are included in this repository.

## Before a real hiring pilot

- Validate challenge prompts with employers and candidates; the app supports employer-authored tasks but does not yet include a verified job-posting import/catalog.
- Add task-specific authenticity checks, evidence flags, live follow-up, and documented human review before treating submissions as trusted proof. The current MVP records a written challenge response and rubric review; it does not yet provide those verification workflows.
- Test the responsive English/Hindi interface on low-end phones and slow networks; offline use and data-saving modes are not implemented yet.
- Test account recovery, email delivery, storage policies, company verification, and the blind/reveal workflow in a non-production Supabase project.
- Add operational controls for account deletion, data retention, candidate appeals, reviewer calibration, backups, rate limits, and abuse reporting.
- Run a privacy/security review and bias audit before using this for hiring decisions. Gemini scores are recommendations, not proof of authenticity or an automatic hiring decision; human reviewers remain responsible for the final assessment and shortlist.
- Pilot in one city with a small number of verified employers and consenting candidates before expanding.
