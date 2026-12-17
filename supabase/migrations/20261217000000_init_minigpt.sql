-- MiniGPT initial database schema
-- Apply only to a fresh Supabase project. The existing hosted project already has
-- these objects; baseline its migration history before applying this file there.

create table public.conversations (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null default 'New chat',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index conversations_user_updated_idx
    on public.conversations (user_id, updated_at desc);

create table public.messages (
    id uuid primary key default gen_random_uuid(),
    conversation_id uuid not null references public.conversations(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    role text not null check (role in ('user', 'assistant')),
    content jsonb not null,
    created_at timestamptz not null default now()
);

create index messages_conversation_created_idx
    on public.messages (conversation_id, created_at);

create index messages_user_idx
    on public.messages (user_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "Users manage their own conversations"
    on public.conversations
    for all
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

create policy "Users read their own messages"
    on public.messages
    for select
    to authenticated
    using (
        (select auth.uid()) = user_id
        and exists (
            select 1
            from public.conversations c
            where c.id = messages.conversation_id
              and c.user_id = (select auth.uid())
        )
    );

create policy "Users add their own messages"
    on public.messages
    for insert
    to authenticated
    with check (
        (select auth.uid()) = user_id
        and exists (
            select 1
            from public.conversations c
            where c.id = messages.conversation_id
              and c.user_id = (select auth.uid())
        )
    );

create policy "Users delete their own messages"
    on public.messages
    for delete
    to authenticated
    using (
        (select auth.uid()) = user_id
        and exists (
            select 1
            from public.conversations c
            where c.id = messages.conversation_id
              and c.user_id = (select auth.uid())
        )
    );

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, delete on public.messages to authenticated;
revoke all on public.conversations, public.messages from anon;
