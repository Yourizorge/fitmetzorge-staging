-- LOCAL durable app only (fotocheck_v1). Reviews made before review_marks existed still count for the 14-day limit.
insert into fmz_fotocheck_local.review_marks(member,at)
 select member,max(at) from fmz_fotocheck_local.reviews group by member
 on conflict(member) do update set at=greatest(fmz_fotocheck_local.review_marks.at,excluded.at);
