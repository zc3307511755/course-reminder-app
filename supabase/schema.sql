-- classly 个人账户与多设备云同步 Supabase 数据库脚本
-- 使用方法：在 Supabase 控制台 -> SQL Editor 中粘贴运行一次即可

-- 1. 个人资料表
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text default '',
  avatar_url text default '',
  school text default '',
  major text default '',
  enroll_year text default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- 2. 云端课表与设置同步表（每个用户一行，覆盖式/手动双向同步）
create table if not exists public.user_sync_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  courses_json jsonb not null default '[]'::jsonb,
  settings_json jsonb not null default '{}'::jsonb,
  adjustments_json jsonb not null default '[]'::jsonb,
  timetables_json jsonb not null default '[]'::jsonb,
  exams_json jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_sync_data enable row level security;

drop policy if exists "Users can view own sync data" on public.user_sync_data;
create policy "Users can view own sync data"
  on public.user_sync_data for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own sync data" on public.user_sync_data;
create policy "Users can insert own sync data"
  on public.user_sync_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own sync data" on public.user_sync_data;
create policy "Users can update own sync data"
  on public.user_sync_data for update
  using (auth.uid() = user_id);
