with ranked_intro as (
  select
    lesson.id,
    row_number() over (partition by lesson.course_id order by lesson.order_index, lesson.id) as position
  from public.lessons as lesson
  where lesson.title_uz ilike '%tanishuv%' or lesson.title_uz ilike '%tanishtiruv%'
)
update public.lessons as lesson
set is_free_preview = coalesce((
  select ranked_intro.position = 1
  from ranked_intro
  where ranked_intro.id = lesson.id
), false);

create or replace function public.has_quiz_access(p_lesson_id uuid)
returns boolean as $$
declare
  v_course_id uuid;
  v_is_free_preview boolean;
  v_title_uz text;
begin
  select course_id, is_free_preview, title_uz
    into v_course_id, v_is_free_preview, v_title_uz
  from public.lessons
  where id = p_lesson_id;

  if v_course_id is null then
    return false;
  end if;

  return (v_is_free_preview and (v_title_uz ilike '%tanishuv%' or v_title_uz ilike '%tanishtiruv%'))
    or public.has_course_access(v_course_id);
end;
$$ language plpgsql security definer set search_path = public;
