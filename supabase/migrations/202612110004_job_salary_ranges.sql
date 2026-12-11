alter table public.jobs
  add column salary_min integer,
  add column salary_max integer,
  add column salary_period text;

alter table public.jobs
  add constraint jobs_salary_range_check
  check (
    (salary_min is null and salary_max is null and salary_period is null)
    or (
      salary_min is not null
      and salary_max is not null
      and salary_period is not null
      and salary_min >= 0
      and salary_max >= salary_min
      and salary_period in ('year', 'month')
    )
  );
