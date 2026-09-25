CREATE TABLE IF NOT EXISTS dna_profiles (
  id TEXT PRIMARY KEY NOT NULL CHECK (id = 'maju'),
  name TEXT NOT NULL,
  face_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  half_body_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  full_body_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  back_asset_id TEXT REFERENCES library_assets(id) ON DELETE SET NULL,
  traits_json TEXT NOT NULL,
  rules_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dna_profile_history (
  id TEXT PRIMARY KEY NOT NULL,
  profile_id TEXT NOT NULL REFERENCES dna_profiles(id) ON DELETE CASCADE,
  snapshot_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dna_profile_history_profile_created
ON dna_profile_history(profile_id, created_at DESC);

INSERT OR IGNORE INTO dna_profiles (
  id,
  name,
  face_asset_id,
  half_body_asset_id,
  full_body_asset_id,
  back_asset_id,
  traits_json,
  rules_json,
  updated_at
) VALUES (
  'maju',
  'MAJU',
  NULL,
  NULL,
  NULL,
  NULL,
  '{"face":{"shape":"Oval, queixo suave","eyes":"Verde-avelã, levemente amendoados","brows":"Castanho-escuras, cheias, arco suave","nose":"Reto e proporcional","lips":"Rosa natural, volume médio, inferior discretamente mais cheio"},"skin":{"tone":"Clara a clara-média","undertone":"Quente-neutro","freckles":"Naturais no nariz e bochechas centrais","texture":"Natural e realista"},"hair":{"base":"Castanho","roots":"Mais escuras","highlights":"Caramelo natural","hairstyleRule":"A identidade de cor é fixa; o penteado pode seguir a cena quando autorizado"},"body":{"build":"Slim feminino com definição natural suave","definition":"Natural, baixa; não atlética","torso":"Comprimento natural, levemente alongado","waist":"Moderadamente estreita e definida"},"proportions":{"legs":"Proporcionais; nunca alongar","hips":"Naturais e proporcionais","thighs":"Sem aumento artificial","bust":"Sem aumento artificial"},"fixed":{"tattoos":"Nenhuma","jewelry":"Somente quando pedida","phone":"Prata com case trançada cobre-marrom quando usado como prop canônico","beautyFilter":"Não usar"}}',
  '["Não alongar pernas, encurtar torso, elevar cintura ou aumentar artificialmente quadris, coxas ou busto.","Não redesenhar o rosto; preservar identidade, sardas, tom de pele e textura realista.","Preservar cor, raiz e luzes do cabelo; o penteado pode seguir a cena quando autorizado.","Não adicionar tatuagens, pulseiras, joias ou marcas não definidas."]',
  '2026-09-25T00:00:00.000Z'
);
