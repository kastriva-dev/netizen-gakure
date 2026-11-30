insert into public.districts(slug,name,description) values('lembah-awal','Lembah Awal','Distrik permukiman di kaki Pegunungan Gakure.') on conflict do nothing;
insert into public.professions(slug,name,description,base_reward) values('pengumpul','Pengumpul','Mengumpulkan bahan dari alam.',12),('pengrajin','Pengrajin','Mengolah bahan menjadi kebutuhan warga.',16),('petani','Petani','Menumbuhkan pangan untuk republik.',14) on conflict do nothing;
insert into public.building_types(slug,name,cost_wgc,cost_gem) values('pondok','Pondok Warga',100,0),('taman-lentera','Taman Lentera',0,5) on conflict do nothing;
insert into public.jobs(profession_id,slug,name,reward_wgc) select id,'tugas-'||slug,'Tugas harian · '||name,base_reward from public.professions on conflict do nothing;
insert into public.plots(district_id,plot_code,grid_x,grid_y) select d.id,'A-'||x||'-'||y,x,y from public.districts d cross join generate_series(1,12) x cross join generate_series(1,8) y on conflict do nothing;
insert into public.announcements(title,body,published)
select 'Selamat datang di Lembah Awal','Republik bersiap menyambut warga pertama. Jelajahi peta dan tentukan profesimu.',true
where not exists(select 1 from public.announcements where title='Selamat datang di Lembah Awal');
