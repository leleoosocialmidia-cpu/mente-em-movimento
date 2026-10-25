-- Favoritar reflexões passa a ser recurso Premium (ler e remover favoritos antigos continua livre).
drop policy own_favorites on public.favorites;
create policy favorites_select on public.favorites for select to authenticated using (user_id = auth.uid());
create policy favorites_delete on public.favorites for delete to authenticated using (user_id = auth.uid());
create policy favorites_insert_premium on public.favorites for insert to authenticated
  with check (user_id = auth.uid() and public.is_premium());
create policy favorites_update_premium on public.favorites for update to authenticated -- usado pelo upsert
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_premium());
