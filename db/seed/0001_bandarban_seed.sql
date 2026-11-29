-- TrailLink Release 1 MVP — Bandarban Canonical Seed Data (T-318)
-- Source: TrailLink Curated Seed (Gate G1 Approved — Zero tactical/security locations)
-- Safe to re-run idempotently via ON CONFLICT DO NOTHING.

BEGIN;

-- 1. Administrative Hierarchy: Chattogram Division -> Bandarban District -> 7 Upazilas
INSERT INTO public.administrative_areas (id, area_level, parent_id, slug, name_en, name_bn, source_reference)
VALUES
  ('10000000-0000-4000-8000-000000000001', 'division', NULL, 'chattogram', 'Chattogram Division', 'চট্টগ্রাম বিভাগ', 'BBS Administrative Units'),
  ('10000000-0000-4000-8000-000000000002', 'district', '10000000-0000-4000-8000-000000000001', 'bandarban', 'Bandarban District', 'বান্দরবান জেলা', 'BBS Administrative Units'),
  ('10000000-0000-4000-8000-000000000101', 'upazila', '10000000-0000-4000-8000-000000000002', 'bandarban-sadar', 'Bandarban Sadar', 'বান্দরবান সদর', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000102', 'upazila', '10000000-0000-4000-8000-000000000002', 'ruma', 'Ruma', 'রুমা', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000103', 'upazila', '10000000-0000-4000-8000-000000000002', 'thanchi', 'Thanchi', 'থানচি', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000104', 'upazila', '10000000-0000-4000-8000-000000000002', 'rowangchhari', 'Rowangchhari', 'রোয়াংছড়ি', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000105', 'upazila', '10000000-0000-4000-8000-000000000002', 'lama', 'Lama', 'লামা', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000106', 'upazila', '10000000-0000-4000-8000-000000000002', 'alikadam', 'Alikadam', 'আলীকদম', 'BBS Upazila Registry'),
  ('10000000-0000-4000-8000-000000000107', 'upazila', '10000000-0000-4000-8000-000000000002', 'naikhongchhari', 'Naikhongchhari', 'নাইক্ষ্যংছড়ি', 'BBS Upazila Registry')
ON CONFLICT (id) DO NOTHING;

-- 2. 21 Canonical Bandarban Destinations (FR-GEO-01, FR-GEO-09)
INSERT INTO public.destinations (id, slug, destination_type, centroid, elevation_m, difficulty, description_en, description_bn, seed_source)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'baklai-para', 'para', ST_SetSRID(ST_MakePoint(92.5198, 21.8425), 4326)::geography, 640, 'challenging', 'Remote hill para along the Thanchi-Tajingdong-Keokradong corridor where stays and transit may require current administrative clearance.', 'থানচি-তাজিংডং-কেওক্রাডং করিডোরের দুর্গম পাহাড়ি পাড়া; এখানে রাত্রিযাপন ও যাতায়াতের জন্য সাম্প্রতিক প্রশাসনিক অনুমতির অবস্থা যাচাই করা জরুরি।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000002', 'keokradong', 'peak', ST_SetSRID(ST_MakePoint(92.5145, 21.9502), 4326)::geography, 986, 'hard', 'Iconic Bandarban mountain peak accessible via Ruma-Boga Lake-Darjeeling Para or Thanchi corridor routes.', 'রুমা-বগা লেক-দার্জিলিং পাড়া বা থানচি রুট দিয়ে পৌঁছানো যায় এমন বান্দরবানের অন্যতম পরিচিত পর্বতশৃঙ্গ।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000003', 'boga-lake', 'lake', ST_SetSRID(ST_MakePoint(92.4694, 21.9794), 4326)::geography, 380, 'moderate', 'High-altitude natural lake in Ruma Upazila serving as a primary staging point for Keokradong and Darjeeling Para.', 'রুমা উপজেলার উচ্চভূমির প্রাকৃতিক হ্রদ, যা কেওক্রাডং ও দার্জিলিং পাড়া যাত্রার প্রধান বিরতিস্থল।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000004', 'tajingdong', 'peak', ST_SetSRID(ST_MakePoint(92.5361, 21.8834), 4326)::geography, 1280, 'challenging', 'Highest recognized peak in Bangladesh along the Ruma-Sherkor Para-Thanchi ridge.', 'রুমা-শেরকর পাড়া-থানচি রিজ সংলগ্ন বাংলাদেশের অন্যতম সর্বোচ্চ পর্বতশৃঙ্গ।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000005', 'boarding-para', 'para', ST_SetSRID(ST_MakePoint(92.5018, 21.8165), 4326)::geography, 580, 'hard', 'Bawm community para in Thanchi Upazila commonly used as an overnight stop between Thanchi, Baklai Para, and Sherkor Para.', 'থানচি উপজেলার বম অধ্যুষিত পাহাড়ি পাড়া, যা থানচি, বাকলাই পাড়া ও শেরকর পাড়ার মাঝে রাত্রিযাপনের স্থান।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000006', 'sherkor-para', 'para', ST_SetSRID(ST_MakePoint(92.5194, 21.8742), 4326)::geography, 790, 'hard', 'High ridge village and key basecamp for ascending Tajingdong along the Ruma-Thanchi ridge.', 'তাজিংডং আরোহণের জন্য অন্যতম প্রধান উচ্চ রিজ পাড়া ও বেসক্যাম্প।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000007', 'sunsowang-para', 'para', ST_SetSRID(ST_MakePoint(92.5182, 21.9261), 4326)::geography, 710, 'hard', 'Hill settlement positioned between Keokradong and Darjeeling Para along the eastern ridge.', 'কেওক্রাডং ও দার্জিলিং পাড়ার মধ্যবর্তী রিজ সংলগ্ন পাহাড়ি গ্রাম।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000008', 'darjeeling-para', 'para', ST_SetSRID(ST_MakePoint(92.5021, 21.9585), 4326)::geography, 820, 'moderate', 'Clean ridge-top para just below Keokradong peak offering homestay accommodation and meals.', 'কেওক্রাডং চূড়ার ঠিক নিচে অবস্থিত পরিচ্ছন্ন পাহাড়ি পাড়া যেখানে হোমস্টে ও খাবারের ব্যবস্থা রয়েছে।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000009', 'ruma-bazar', 'admin_hub', ST_SetSRID(ST_MakePoint(92.4161, 22.0544), 4326)::geography, 45, 'easy', 'Upazila administrative and registration hub for Ruma treks toward Boga Lake, Keokradong, and Tajingdong.', 'বগা লেক, কেওক্রাডং ও তাজিংডং ট্রেকের প্রধান প্রশাসনিক নিবন্ধন ও যাতায়াত কেন্দ্র।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000010', 'thanchi-bazar', 'admin_hub', ST_SetSRID(ST_MakePoint(92.4294, 21.7878), 4326)::geography, 60, 'easy', 'Sangu river gateway and administrative registration point for Thanchi, Remakri, Nafakhum, and Baklai treks.', 'সাঙ্গু নদীর তীরে থানচি, রেমাক্রি, নাফাখুম ও বাকলাই ট্রেকের প্রবেশদ্বার ও নিবন্ধন কেন্দ্র।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000011', 'nafakhum', 'waterfall', ST_SetSRID(ST_MakePoint(92.5179, 21.7145), 4326)::geography, 180, 'moderate', 'Powerful cascade along the Remakri river reached by boat from Thanchi and trekking past Remakri.', 'থানচি থেকে নৌকা ও রেমাক্রি হয়ে পৌঁছানো রেমাক্রি খালের প্রসিদ্ধ জলপ্রপাত।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000012', 'amiakhum', 'waterfall', ST_SetSRID(ST_MakePoint(92.5675, 21.6628), 4326)::geography, 220, 'challenging', 'Remote cascade near Thuishapara and Satvai Khum requiring full day trekking from Remakri.', 'থুইসাপাড়া ও সাতভাই খুম সংলগ্ন দুর্গম জলপ্রপাত।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000013', 'remakri', 'trailhead', ST_SetSRID(ST_MakePoint(92.4872, 21.7276), 4326)::geography, 135, 'moderate', 'River confluence village and boat-to-trail staging point for Nafakhum and Amiakhum.', 'নাফাখুম ও আমিয়াখুম যাত্রার প্রধান নদী-সংযোগ গ্রাম ও ট্রেইলহেড।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000014', 'tindu', 'para', ST_SetSRID(ST_MakePoint(92.4648, 21.7664), 4326)::geography, 95, 'easy', 'Sangu river settlement between Thanchi and Remakri known for Raja Pathor rapids.', 'থানচি ও রেমাক্রির মাঝে সাঙ্গু নদীর তীরে অবস্থিত সুন্দর পাড়া ও রাজাপাথর এলাকা।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000015', 'saka-haphong', 'peak', ST_SetSRID(ST_MakePoint(92.6098, 21.7867), 4326)::geography, 1052, 'challenging', 'High borderland ridge peak near Mowdok range in eastern Thanchi.', 'থানচির পূর্বাঞ্চলীয় মদক রেঞ্জের অন্যতম উচ্চতম শৃঙ্গ।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000016', 'jadiphai-waterfall', 'waterfall', ST_SetSRID(ST_MakePoint(92.5318, 21.9331), 4326)::geography, 540, 'hard', 'Steep jungle-valley waterfall accessed down from Keokradong and Passing Para.', 'কেওক্রাডং ও পাসিং পাড়া থেকে নিচে নেমে পৌঁছানো দুর্গম পাহাড়ি ঝর্ণা।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000017', 'rijuk-waterfall', 'waterfall', ST_SetSRID(ST_MakePoint(92.4119, 22.0258), 4326)::geography, 80, 'easy', 'Year-round Sangu riverside waterfall south of Ruma Bazar.', 'রুমা বাজারের দক্ষিণে সাঙ্গু নদীর তীরবর্তী বারোমাসি ঝর্ণা।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000018', 'debotakhum', 'valley', ST_SetSRID(ST_MakePoint(92.3458, 22.1592), 4326)::geography, 160, 'moderate', 'Narrow limestone canyon traversed by bamboo raft in Rowangchhari Upazila.', 'রোয়াংছড়ি উপজেলার পাথুরে গিরিখাত যা বাঁশের ভেলায় অতিক্রম করা হয়।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000019', 'chimbuk-hill', 'viewpoint', ST_SetSRID(ST_MakePoint(92.2662, 22.0294), 4326)::geography, 762, 'easy', 'High roadside ridge viewpoint linking Bandarban Sadar to Ruma and Thanchi.', 'বান্দরবান সদর থেকে রুমা ও থানচিগামী সড়কের বিখ্যাত পাহাড়ি ভিউপয়েন্ট।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000020', 'nilgiri', 'viewpoint', ST_SetSRID(ST_MakePoint(92.3229, 21.9154), 4326)::geography, 670, 'easy', 'Cloud-line ridge viewpoint on the Chimbuk-Thanchi road.', 'চিম্বুক-থানচি সড়কের মেঘছোঁয়া রিজ ভিউপয়েন্ট।', 'TrailLink Curated Seed'),
  ('20000000-0000-4000-8000-000000000021', 'dim-pahar', 'viewpoint', ST_SetSRID(ST_MakePoint(92.3694, 21.7418), 4326)::geography, 830, 'easy', 'High mountain road pass connecting Alikadam and Thanchi.', 'আলীকদম ও থানচি সংযোগকারী দেশের অন্যতম উঁচু পাহাড়ি গিরিপথ।', 'TrailLink Curated Seed')
ON CONFLICT (id) DO NOTHING;

-- 3. Destination <-> Upazila Mapping
INSERT INTO public.destination_administrative_areas (destination_id, area_id, is_primary)
VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000103', FALSE),
  ('20000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000102', TRUE),
  ('20000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000104', TRUE),
  ('20000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000101', TRUE),
  ('20000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000103', TRUE),
  ('20000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000106', TRUE),
  ('20000000-0000-4000-8000-000000000021', '10000000-0000-4000-8000-000000000103', FALSE)
ON CONFLICT DO NOTHING;

-- 4. Bilingual Canonical Names + Alternate Spellings / Transliteration Aliases
INSERT INTO public.destination_names (destination_id, language_code, name, name_type, search_weight)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'en', 'Baklai Para', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000001', 'bn', 'বাকলাই পাড়া', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000001', 'en', 'Boklai Para', 'alternate_spelling', 0.95),
  ('20000000-0000-4000-8000-000000000001', 'en', 'Baklai', 'abbreviated', 0.85),
  ('20000000-0000-4000-8000-000000000002', 'en', 'Keokradong', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000002', 'bn', 'কেওক্রাডং', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000002', 'en', 'Kewkradong', 'alternate_spelling', 0.95),
  ('20000000-0000-4000-8000-000000000003', 'en', 'Boga Lake', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000003', 'bn', 'বগা লেক', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000003', 'en', 'Bogalake', 'transliteration', 0.90),
  ('20000000-0000-4000-8000-000000000004', 'en', 'Tajingdong (Bijoy)', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000004', 'bn', 'তাজিংডং (বিজয়)', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000004', 'en', 'Tazingdong', 'alternate_spelling', 0.95),
  ('20000000-0000-4000-8000-000000000005', 'en', 'Boarding Para', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000005', 'bn', 'বোর্ডিং পাড়া', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000005', 'en', 'Boparding Para', 'transliteration', 0.90),
  ('20000000-0000-4000-8000-000000000005', 'en', 'Boardinghpara', 'transliteration', 0.90),
  ('20000000-0000-4000-8000-000000000006', 'en', 'Sherkor Para', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000006', 'bn', 'শেরকর পাড়া', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000007', 'en', 'Sunsowang Para', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000007', 'bn', 'সুনসং পাড়া', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000008', 'en', 'Darjeeling Para', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000008', 'bn', 'দার্জিলিং পাড়া', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000009', 'en', 'Ruma Bazar', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000009', 'bn', 'রুমা বাজার', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000010', 'en', 'Thanchi Bazar', 'canonical', 1.00),
  ('20000000-0000-4000-8000-000000000010', 'bn', 'থানচি বাজার', 'canonical', 1.00)
ON CONFLICT DO NOTHING;

COMMIT;
