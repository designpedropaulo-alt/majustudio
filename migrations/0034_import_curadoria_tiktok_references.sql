-- Importa a curadoria enviada em curadoria-perfis-tiktok.xlsx para Referências.
-- Evita duplicatas por profile_url.

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-001-_agathacaldani','_agathacaldani','@_agathacaldani','tiktok','Beleza','https://www.tiktok.com/@_agathacaldani',NULL,NULL,274500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@_agathacaldani');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-002-_clararrc','_clararrc','@_clararrc','tiktok','Fitness','https://www.tiktok.com/@_clararrc',NULL,NULL,725400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@_clararrc');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-003-_giovargas','_giovargas','@_giovargas','tiktok','Moda','https://www.tiktok.com/@_giovargas',NULL,NULL,157800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@_giovargas');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-004-anaacdaily','anaacdaily','@anaacdaily','tiktok','Rotina, Fitness','https://www.tiktok.com/@anaacdaily',NULL,NULL,48600,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@anaacdaily');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-005-angelacostacreator','angelacostacreator','@angelacostacreator','tiktok','Beleza, GRWM','https://www.tiktok.com/@angelacostacreator',NULL,NULL,6141,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@angelacostacreator');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-006-annamaria_767','annamaria_767','@annamaria_767','tiktok','Moda, Looks, Fitness','https://www.tiktok.com/@annamaria_767',NULL,NULL,40000,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@annamaria_767');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-007-autocuidadoagora','autocuidadoagora','@autocuidadoagora','tiktok','Dicas, Beleza','https://www.tiktok.com/@autocuidadoagora',NULL,NULL,6336,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@autocuidadoagora');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-008-belaabraga_','belaabraga_','@belaabraga_','tiktok','Moda, Looks','https://www.tiktok.com/@belaabraga_',NULL,NULL,35900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@belaabraga_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-009-brunabpereir','brunabpereir','@brunabpereir','tiktok','Rotina, Lifestyle','https://www.tiktok.com/@brunabpereir',NULL,NULL,36000,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@brunabpereir');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-010-campossdaniela','campossdaniela','@campossdaniela','tiktok','Rotina, Fitness','https://www.tiktok.com/@campossdaniela',NULL,NULL,13600,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@campossdaniela');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-011-cariocadagema_rj','cariocadagema_rj','@cariocadagema_rj','tiktok','Beleza, Autocuidado','https://www.tiktok.com/@cariocadagema_rj',NULL,NULL,14300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@cariocadagema_rj');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-012-carolmarquesconsultoria','carolmarquesconsultoria','@carolmarquesconsultoria','tiktok','Dicas, Moda','https://www.tiktok.com/@carolmarquesconsultoria',NULL,NULL,14700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@carolmarquesconsultoria');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-013-cdigo.visual1','cdigo.visual1','@cdigo.visual1','tiktok','Dicas, Imagem','https://www.tiktok.com/@cdigo.visual1',NULL,NULL,20100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@cdigo.visual1');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-014-dailydabiiams','dailydabiiams','@dailydabiiams','tiktok','Rotina, Looks, Beleza','https://www.tiktok.com/@dailydabiiams',NULL,NULL,1476,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@dailydabiiams');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-015-drezadaily','drezadaily','@drezadaily','tiktok','Looks, Lifestyle','https://www.tiktok.com/@drezadaily',NULL,NULL,8475,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@drezadaily');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-016-duda.rezende65','duda.rezende65','@duda.rezende65','tiktok','Rotina, Fitness','https://www.tiktok.com/@duda.rezende65',NULL,NULL,NULL,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@duda.rezende65');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-017-dudasguimaraes','dudasguimaraes','@dudasguimaraes','tiktok','Beleza, Lifestyle','https://www.tiktok.com/@dudasguimaraes',NULL,NULL,106400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@dudasguimaraes');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-018-edilmasousaof','edilmasousaof','@edilmasousaof','tiktok','Beleza','https://www.tiktok.com/@edilmasousaof',NULL,NULL,608500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@edilmasousaof');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-019-eduardanossol','eduardanossol','@eduardanossol','tiktok','Looks, Rotina','https://www.tiktok.com/@eduardanossol',NULL,NULL,NULL,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@eduardanossol');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-020-elizaebthh','elizaebthh','@elizaebthh','tiktok','Moda, Looks','https://www.tiktok.com/@elizaebthh',NULL,NULL,23700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@elizaebthh');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-021-eudanibenites','eudanibenites','@eudanibenites','tiktok','Dicas, Beleza','https://www.tiktok.com/@eudanibenites',NULL,NULL,80700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@eudanibenites');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-022-euamandavecchi','euamandavecchi','@euamandavecchi','tiktok','Beleza, Lifestyle','https://www.tiktok.com/@euamandavecchi',NULL,NULL,459100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@euamandavecchi');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-023-evecardosov','evecardosov','@evecardosov','tiktok','Moda','https://www.tiktok.com/@evecardosov',NULL,NULL,2100000,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@evecardosov');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-024-evelynthayanee','evelynthayanee','@evelynthayanee','tiktok','Rotina, Lifestyle','https://www.tiktok.com/@evelynthayanee',NULL,NULL,185900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@evelynthayanee');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-025-fequeirozofc','fequeirozofc','@fequeirozofc','tiktok','Humor, Trends','https://www.tiktok.com/@fequeirozofc',NULL,NULL,110300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@fequeirozofc');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-026-feterencio_','feterencio_','@feterencio_','tiktok','Beleza, GRWM, Rotina','https://www.tiktok.com/@feterencio_',NULL,NULL,19100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@feterencio_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-027-gabrielabotelho_','gabrielabotelho_','@gabrielabotelho_','tiktok','Beleza','https://www.tiktok.com/@gabrielabotelho_',NULL,NULL,138300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@gabrielabotelho_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-028-gabbex_','gabbex_','@gabbex_','tiktok','Beleza','https://www.tiktok.com/@gabbex_',NULL,NULL,243500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@gabbex_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-029-giulliacortez','giulliacortez','@giulliacortez','tiktok','Dicas, Beleza, GRWM','https://www.tiktok.com/@giulliacortez',NULL,NULL,53200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@giulliacortez');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-030-isaaoliveiral','isaaoliveiral','@isaaoliveiral','tiktok','Lifestyle, Fitness','https://www.tiktok.com/@isaaoliveiral',NULL,NULL,183300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@isaaoliveiral');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-031-judmetrio','judmetrio','@judmetrio','tiktok','Moda, Beleza, Lifestyle','https://www.tiktok.com/@judmetrio',NULL,NULL,31700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@judmetrio');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-032-juhmariano','juhmariano','@juhmariano','tiktok','Looks, Moda','https://www.tiktok.com/@juhmariano',NULL,NULL,58900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@juhmariano');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-033-juliadinizf','juliadinizf','@juliadinizf','tiktok','Looks, Lifestyle','https://www.tiktok.com/@juliadinizf',NULL,NULL,23100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@juliadinizf');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-034-kauanecors','kauanecors','@kauanecors','tiktok','Fitness','https://www.tiktok.com/@kauanecors',NULL,NULL,57800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@kauanecors');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-035-lanay.matos','lanay.matos','@lanay.matos','tiktok','Beleza, GRWM','https://www.tiktok.com/@lanay.matos',NULL,NULL,9693,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@lanay.matos');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-036-lararafaellyv','lararafaellyv','@lararafaellyv','tiktok','Fitness','https://www.tiktok.com/@lararafaellyv',NULL,NULL,447900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@lararafaellyv');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-037-laysacarvalhor','laysacarvalhor','@laysacarvalhor','tiktok','Beleza, GRWM','https://www.tiktok.com/@laysacarvalhor',NULL,NULL,14200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@laysacarvalhor');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-038-leticiacarvalhss','leticiacarvalhss','@leticiacarvalhss','tiktok','Beleza, GRWM','https://www.tiktok.com/@leticiacarvalhss',NULL,NULL,36900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@leticiacarvalhss');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-039-letticiazago','letticiazago','@letticiazago','tiktok','Rotina','https://www.tiktok.com/@letticiazago',NULL,NULL,411,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@letticiazago');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-040-luana.morais_','luana.morais_','@luana.morais_','tiktok','Moda, Imagem','https://www.tiktok.com/@luana.morais_',NULL,NULL,150800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@luana.morais_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-041-majuandradeb','majuandradeb','@majuandradeb','tiktok','Perfil próprio','https://www.tiktok.com/@majuandradeb',NULL,NULL,4,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@majuandradeb');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-042-manoelyramos','manoelyramos','@manoelyramos','tiktok','Moda, Looks, Beleza','https://www.tiktok.com/@manoelyramos',NULL,NULL,22300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@manoelyramos');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-043-marcelacunhha','marcelacunhha','@marcelacunhha','tiktok','Dicas, Fitness','https://www.tiktok.com/@marcelacunhha',NULL,NULL,39000,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@marcelacunhha');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-044-mariamaiablog','mariamaiablog','@mariamaiablog','tiktok','Dicas, Beleza','https://www.tiktok.com/@mariamaiablog',NULL,NULL,45800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@mariamaiablog');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-045-mavi_monteiro','mavi_monteiro','@mavi_monteiro','tiktok','Moda, Looks','https://www.tiktok.com/@mavi_monteiro',NULL,NULL,80700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@mavi_monteiro');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-046-mirelaasl','mirelaasl','@mirelaasl','tiktok','Rotina, Looks, Fitness','https://www.tiktok.com/@mirelaasl',NULL,NULL,27400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@mirelaasl');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-047-mirellacarolll','mirellacarolll','@mirellacarolll','tiktok','Beleza','https://www.tiktok.com/@mirellacarolll',NULL,NULL,245300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@mirellacarolll');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-048-natdeusdara','natdeusdara','@natdeusdara','tiktok','Beleza','https://www.tiktok.com/@natdeusdara',NULL,NULL,335700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@natdeusdara');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-049-peledeporcelana_','peledeporcelana_','@peledeporcelana_','tiktok','Beleza, Skincare','https://www.tiktok.com/@peledeporcelana_',NULL,NULL,107400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@peledeporcelana_');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-050-pizzettipam','pizzettipam','@pizzettipam','tiktok','Beleza, Skincare','https://www.tiktok.com/@pizzettipam',NULL,NULL,34400,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@pizzettipam');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-051-rafaelavidal.fit','rafaelavidal.fit','@rafaelavidal.fit','tiktok','Fitness','https://www.tiktok.com/@rafaelavidal.fit',NULL,NULL,6747,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@rafaelavidal.fit');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-052-raqvasconcellos','raqvasconcellos','@raqvasconcellos','tiktok','Beleza, Lifestyle','https://www.tiktok.com/@raqvasconcellos',NULL,NULL,233600,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@raqvasconcellos');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-053-raqueltalitastyle','raqueltalitastyle','@raqueltalitastyle','tiktok','Moda','https://www.tiktok.com/@raqueltalitastyle',NULL,NULL,252900,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@raqueltalitastyle');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-054-sthegeponi','sthegeponi','@sthegeponi','tiktok','Dicas, Moda','https://www.tiktok.com/@sthegeponi',NULL,NULL,20300,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@sthegeponi');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-055-tainarabeelo','tainarabeelo','@tainarabeelo','tiktok','Moda, Looks','https://www.tiktok.com/@tainarabeelo',NULL,NULL,29500,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@tainarabeelo');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-056-tayane_carmodaily','tayane_carmodaily','@tayane_carmodaily','tiktok','Dicas, Fitness','https://www.tiktok.com/@tayane_carmodaily',NULL,NULL,13200,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@tayane_carmodaily');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-057-thaismpires','thaismpires','@thaismpires','tiktok','Beleza','https://www.tiktok.com/@thaismpires',NULL,NULL,103100,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@thaismpires');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-058-universodaily.manu','universodaily.manu','@universodaily.manu','tiktok','Looks, Dicas','https://www.tiktok.com/@universodaily.manu',NULL,NULL,NULL,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@universodaily.manu');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-059-vanessarrferreiraa','vanessarrferreiraa','@vanessarrferreiraa','tiktok','Beleza','https://www.tiktok.com/@vanessarrferreiraa',NULL,NULL,16800,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@vanessarrferreiraa');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-060-yaszou','yaszou','@yaszou','tiktok','Moda, Beleza','https://www.tiktok.com/@yaszou',NULL,NULL,6200000,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@yaszou');

INSERT INTO reference_profiles(id,name,handle,platform,category,profile_url,avatar_url,bio,followers_count,metadata_status,favorite,created_at,updated_at)
SELECT 'curadoria-tiktok-061-zarasantiiago','zarasantiiago','@zarasantiiago','tiktok','Beleza','https://www.tiktok.com/@zarasantiiago',NULL,NULL,862700,'imported',0,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS (SELECT 1 FROM reference_profiles WHERE profile_url='https://www.tiktok.com/@zarasantiiago');

