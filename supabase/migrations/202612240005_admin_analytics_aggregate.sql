-- Compute admin dashboard metrics in Postgres. The old page fetched every
-- payment, enrollment, subscription, and installment lead into Node just to
-- sum/count them, which gets slower and can silently hit PostgREST row caps.
create or replace function public.get_admin_analytics_metrics(
  p_month_start timestamptz,
  p_now timestamptz
)
returns table (
  total_students bigint,
  active_subscribers bigint,
  unique_buyers bigint,
  total_revenue bigint,
  month_revenue bigint,
  new_leads bigint,
  vip_offered_leads bigint,
  downsell_subscribed bigint,
  installment_new bigint,
  installment_contacted bigint,
  installment_converted bigint,
  installment_declined bigint,
  open_pipeline_value bigint,
  converted_pipeline_value bigint,
  overdue_installments bigint,
  pending_reviews bigint,
  total_courses bigint,
  published_courses bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    (select count(*) from profiles where role = 'student'),
    (select count(distinct user_id) from subscriptions
      where status = 'active' and current_period_end > p_now),
    (select count(distinct user_id) from enrollments),
    (select coalesce(sum(amount), 0)::bigint from payments where status = 'paid'),
    (select coalesce(sum(amount), 0)::bigint from payments
      where status = 'paid' and created_at >= p_month_start),
    (select count(*) from profiles where lead_status = 'new_lead'),
    (select count(*) from profiles where lead_status = 'vip_offered'),
    (select count(*) from profiles where lead_status = 'downsell_subscribed'),
    (select count(*) from installment_leads where status = 'new'),
    (select count(*) from installment_leads where status = 'contacted'),
    (select count(*) from installment_leads where status = 'converted'),
    (select count(*) from installment_leads where status = 'declined'),
    (select coalesce(sum(total_amount), 0)::bigint from installment_leads
      where status in ('new', 'contacted')),
    (select coalesce(sum(total_amount), 0)::bigint from installment_leads
      where status = 'converted'),
    (select count(*) from installment_payments
      where status = 'pending' and due_date < p_now),
    (select count(*) from course_reviews where status = 'pending'),
    (select count(*) from courses),
    (select count(*) from courses where is_published = true);
$$;

revoke all on function public.get_admin_analytics_metrics(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.get_admin_analytics_metrics(timestamptz, timestamptz) to service_role;
