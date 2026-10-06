ALTER TABLE reference_profiles ADD COLUMN collection TEXT NOT NULL DEFAULT 'brasil';
ALTER TABLE reference_profiles ADD COLUMN country TEXT;
CREATE INDEX IF NOT EXISTS idx_reference_profiles_collection_updated ON reference_profiles(collection,updated_at DESC);

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-001-skincarebyasmine','Yasmine | Skincare & Haircare','@skincarebyasmine','tiktok','Dicas','https://www.tiktok.com/@skincarebyasmine',NULL,'Glow Tips ✨ Skincare • Haircare • Lashserum 💌 yasmine.mahjoub@icloud.com 📸 IG: @skincarebyasmine 👻 Snap: skincarebyasmin',89400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@skincarebyasmine');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-002-skinwithnai','Naïkey','@skinwithnai','tiktok','Dicas','https://www.tiktok.com/@skinwithnai',NULL,'✨ Je t’aide à comprendre ce dont ta peau a besoin ✉️ naikey.collab@gmail.com ↓ Ton guide gratuit pour comprendre ton hyperpigmentation',97100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@skinwithnai');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-003-anapao-jimenez','Ana Pao Jiménez','@anapao.jimenez','tiktok','Dicas','https://www.tiktok.com/@anapao.jimenez',NULL,'fashion, tips & my life | México anapao@em.agency',116600,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','México'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@anapao.jimenez');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-004-nabzei','Zeïnab','@nabzei','tiktok','Dicas','https://www.tiktok.com/@nabzei',NULL,'Bienvenue dans ta safe place 💕 Entre conseils beauté & moments de vie 🌸✨🦋 📸 IG : zeinabwane / Ytb : Zeiinab 📥 Partenariats: zeinab.wane@hotmail.com 📍Paris',268500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@nabzei');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-005-merykeee','merykee','@merykeee','tiktok','Dicas','https://www.tiktok.com/@merykeee',NULL,'10 recettes pour une peau sans boutons et sans imperfections 👇',103600,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@merykeee');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-006-anouchkagauthier','Anouchka','@anouchkagauthier','tiktok','Beleza e GRWM','https://www.tiktok.com/@anouchkagauthier',NULL,NULL,22100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@anouchkagauthier');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-007-chiaraapetrucci','Chiara•MakeUp✨','@chiaraapetrucci','tiktok','Beleza e GRWM','https://www.tiktok.com/@chiaraapetrucci',NULL,'💄Qui si parla di make up!✨ IG @chiaraapetrucci 💌 kiara.petrucci@gmail.com',9988,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Itália'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@chiaraapetrucci');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-008-gnydn-irem','irem🐆','@gnydn_irem','tiktok','Beleza e GRWM','https://www.tiktok.com/@gnydn_irem',NULL,'𝐵𝑜𝑟𝑛 𝑡𝑜 𝑑𝑖𝑒.',147,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@gnydn_irem');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-009-michellegonzaleezzz','Michi🌺','@michellegonzaleezzz','tiktok','Beleza e GRWM','https://www.tiktok.com/@michellegonzaleezzz',NULL,'model, lifestyle and beauty ig: michellegonzaleezzz <3 collabs.michi@gmail.com 📩',16900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@michellegonzaleezzz');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-010-paulaldanaa','Pau 🍸','@paulaldanaa','tiktok','Beleza e GRWM','https://www.tiktok.com/@paulaldanaa',NULL,'Your internet girlie skincare | makeup | lifestyle 💌: paulaldanacanovas@gmail.com',84400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@paulaldanaa');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-011-mariagutiiierrez','mery','@mariagutiiierrez','tiktok','Moda','https://www.tiktok.com/@mariagutiiierrez',NULL,NULL,3858,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@mariagutiiierrez');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-012-sofiafloressem','Sofía Flores','@sofiafloressem','tiktok','Moda','https://www.tiktok.com/@sofiafloressem',NULL,'Ecuador📍 Content Creator // Fashion sofiaa.floressem@gmail.com ✉️',114700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@sofiafloressem');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-013-lesperlesdebrunette','Celia - Brunette','@lesperlesdebrunette','tiktok','Moda','https://www.tiktok.com/@lesperlesdebrunette',NULL,'Célia ✨ Brunette Coiffure • Mode • Beauté Je t’aide à être stylée et bien coiffée 🤝🏻',209400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@lesperlesdebrunette');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-014-sarah-kassmi','Le dressing de Sarah','@sarah.kassmi','tiktok','Moda','https://www.tiktok.com/@sarah.kassmi',NULL,'ur shopping bestie',282800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@sarah.kassmi');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-015-rocioaggv','Rocío Arribas','@rocioaggv','tiktok','Moda','https://www.tiktok.com/@rocioaggv',NULL,'Beauty, Makeup & Hair rocioarribas@twic.es ig: @rocioaggv',259900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@rocioaggv');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-016-larabonavoglia','Lara Bonavoglia','@larabonavoglia','tiktok','Looks','https://www.tiktok.com/@larabonavoglia',NULL,'💌infolarabonavoglia@gmail.com madrid ig: larabonavoglia',38200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@larabonavoglia');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-017-davinia-ac','Daviniaa','@davinia_ac','tiktok','Looks','https://www.tiktok.com/@davinia_ac',NULL,'moda, maquillaje y un poco de mi vida 🌸 Ig: davinia.ac',2825,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@davinia_ac');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-018-vanessagrro','Vanessa Guerrero','@vanessagrro','tiktok','Looks','https://www.tiktok.com/@vanessagrro',NULL,'fotógrafa | travel | fit | girly content 💫 ig @vanessagrro 🧚‍♀️',37200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','México'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@vanessagrro');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-019-clararnzz','Clara Ranz','@clararnzz','tiktok','Looks','https://www.tiktok.com/@clararnzz',NULL,'Ig: clararnzz contacto@stuffagency.es mi marca de joyas ✨@GALATEA',816800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@clararnzz');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-020-annahmelia','annahhh','@annahmelia','tiktok','Looks','https://www.tiktok.com/@annahmelia',NULL,'insta: annahmelia 💖🎀💕🌸💞🩷 email: annah.westrop7@gmail.com',193200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','México'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@annahmelia');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-021-liccchkasi','Angelika/bcn','@liccchkasi','tiktok','Rotina','https://www.tiktok.com/@liccchkasi',NULL,'📍Barcelona 📩 angeliccchkasi@gmail.com inst. liccchkasi',4531,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@liccchkasi');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-022-paulimm2','paulimm <3','@paulimm2','tiktok','Rotina','https://www.tiktok.com/@paulimm2',NULL,'madrid moda | lifestyle',397,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@paulimm2');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-023-abrilschapo','Abril Schapo','@abrilschapo','tiktok','Rotina','https://www.tiktok.com/@abrilschapo',NULL,'Abi Actriz, Cantante <3💫',59800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@abrilschapo');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-024-rovesia','rovesia','@rovesia','tiktok','Rotina','https://www.tiktok.com/@rovesia',NULL,'Selfcare for the girlies From Paris 💌 rovesia@icloud.com ig : paulinepltr_',37700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@rovesia');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-025-linslocket','linslocket','@linslocket','tiktok','Rotina','https://www.tiktok.com/@linslocket',NULL,'studying abroad in 🇰🇷 documenting the little things! dm for inquiries 🤍',5266,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Coreia do Sul'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@linslocket');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-026-lauralopez-fit','lauralopez.fit','@lauralopez.fit','tiktok','Fitness','https://www.tiktok.com/@lauralopez.fit',NULL,'Equilibrio entre lo fit y lo real🧘🏼‍♀️',52200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','Espanha'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@lauralopez.fit');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-027-fitbyhajar','Hajar ☆','@fitbyhajar','tiktok','Fitness','https://www.tiktok.com/@fitbyhajar',NULL,'ta gym sis, tous ses tips pour toi☆ fitness • nutrition • lagree contact@byhajar.com',15800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@fitbyhajar');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-028-amandine-fit','Amandine','@amandine.fit','tiktok','Fitness','https://www.tiktok.com/@amandine.fit',NULL,'📍 Paris Food | Fit | Wellness Cherche "Nutrima" sur l''App Store',3552,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@amandine.fit');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-029-aliceroy-fit','Alice Roy','@aliceroy_fit','tiktok','Fitness','https://www.tiktok.com/@aliceroy_fit',NULL,'@DFYNE athlete ~ ALICE @Reformed ~ ALICEROY @Ultrahuman ~ ULTRAALICEROY10',18800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','França'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@aliceroy_fit');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at,collection,country)
SELECT 'curadoria-intl-030-reginabarceloo','regina','@reginabarceloo','tiktok','Fitness','https://www.tiktok.com/@reginabarceloo',NULL,'tab / mty 18yo | 5’1” | 56kg ig: reginabarceloo @Cal AI code: REGINA única cuenta',139500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now'),'internacional','México'
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@reginabarceloo');

