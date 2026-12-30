-- Preserve the original combined field for older clients and the existing participant check.
do $$
declare def text := pg_get_functiondef('public.chat45(uuid,text,uuid,text,uuid[])'::regprocedure);
begin
 if position('''reactions'',concat_ws' in def)=0 then raise exception 'unexpected chat function'; end if;
 if position('''own'',x.emoji' in def)=0 then
  execute replace(def,'''reactions'',concat_ws','''own'',x.emoji,''other'',y.emoji,''reactions'',concat_ws');
 end if;
end$$;
