insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('rafeeq-avatars','rafeeq-avatars',false,5242880,array['image/jpeg']);
create policy rafeeq_avatar_owner on storage.objects for all to authenticated
using(bucket_id='rafeeq-avatars' and name=(select auth.uid())::text || '.jpg')
with check(bucket_id='rafeeq-avatars' and name=(select auth.uid())::text || '.jpg');
