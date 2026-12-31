-- Season 2027 preparation, multi-season historical support, driver headshots,
-- and World Constructors' Championship (WCC) predictions.

-- =============================================================================
-- 1. MULTI-SEASON COLUMNS & CONSTRAINTS
-- =============================================================================

-- Races: tag existing 2026 races and index by (season, race_date) & (season, round)
ALTER TABLE public.races
  ADD COLUMN IF NOT EXISTS season INTEGER NOT NULL DEFAULT 2026;

CREATE INDEX IF NOT EXISTS idx_races_season_date
  ON public.races (season, race_date);

CREATE UNIQUE INDEX IF NOT EXISTS idx_races_season_round
  ON public.races (season, round);

-- Drivers: add official headshot URL and active seasons array
ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS headshot_url TEXT,
  ADD COLUMN IF NOT EXISTS seasons INTEGER[] NOT NULL DEFAULT ARRAY[2026, 2027];

CREATE INDEX IF NOT EXISTS idx_drivers_seasons
  ON public.drivers USING GIN (seasons);

-- WDC predictions: scope uniquely per (player_id, season)
ALTER TABLE public.wdc_predictions
  ADD COLUMN IF NOT EXISTS season INTEGER NOT NULL DEFAULT 2026;

ALTER TABLE public.wdc_predictions
  DROP CONSTRAINT IF EXISTS wdc_predictions_player_id_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'wdc_predictions_player_id_season_key'
      AND conrelid = 'public.wdc_predictions'::regclass
  ) THEN
    ALTER TABLE public.wdc_predictions
      ADD CONSTRAINT wdc_predictions_player_id_season_key UNIQUE (player_id, season);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_wdc_predictions_season_player
  ON public.wdc_predictions (season, player_id);

-- Player scores: add season column and support 'wcc' score_type
ALTER TABLE public.player_scores
  ADD COLUMN IF NOT EXISTS season INTEGER NOT NULL DEFAULT 2026;

ALTER TABLE public.player_scores
  DROP CONSTRAINT IF EXISTS player_scores_score_type_check;

ALTER TABLE public.player_scores
  ADD CONSTRAINT player_scores_score_type_check
  CHECK (score_type IN ('race', 'pole', 'wdc', 'wcc'));

CREATE INDEX IF NOT EXISTS idx_player_scores_season_player
  ON public.player_scores (season, player_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_player_scores_season_championship
  ON public.player_scores (player_id, season, score_type)
  WHERE race_id IS NULL;

-- =============================================================================
-- 2. WORLD CONSTRUCTORS' CHAMPIONSHIP (WCC) PREDICTION TABLES
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wcc_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  season INTEGER NOT NULL DEFAULT 2027,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (player_id, season)
);

CREATE TABLE IF NOT EXISTS public.wcc_prediction_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prediction_id UUID NOT NULL REFERENCES public.wcc_predictions(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL,
  predicted_position INTEGER NOT NULL CHECK (predicted_position BETWEEN 1 AND 11),
  UNIQUE (prediction_id, predicted_position),
  UNIQUE (prediction_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_wcc_predictions_season_player
  ON public.wcc_predictions (season, player_id);

CREATE INDEX IF NOT EXISTS idx_wcc_prediction_positions_prediction_id
  ON public.wcc_prediction_positions (prediction_id);

-- Enable RLS on new tables (server-side service_role writes; public read for league views)
ALTER TABLE public.wcc_predictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wcc_prediction_positions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wcc_predictions' AND policyname = 'wcc_predictions_public_read'
  ) THEN
    CREATE POLICY "wcc_predictions_public_read"
      ON public.wcc_predictions FOR SELECT TO anon, authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wcc_prediction_positions' AND policyname = 'wcc_prediction_positions_public_read'
  ) THEN
    CREATE POLICY "wcc_prediction_positions_public_read"
      ON public.wcc_prediction_positions FOR SELECT TO anon, authenticated USING (true);
  END IF;
END $$;

-- =============================================================================
-- 3. UPDATE DRIVERS FOR 2027 LINEUP & VERIFIED HEADSHOTS
-- =============================================================================

-- Esteban Ocon raced in 2026 only (replaced by Rafael Camara at Haas for 2027)
UPDATE public.drivers
SET seasons = ARRAY[2026]
WHERE id = 'esteban_ocon';

-- Lando Norris returns to #4 for 2027
UPDATE public.drivers
SET number = 4
WHERE id = 'lando_norris';

-- Verified official Formula 1 headshot URLs (sourced via OpenF1)
UPDATE public.drivers SET headshot_url = v.url
FROM (VALUES
  ('lando_norris',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/L/LANNOR01_Lando_Norris/lannor01.png.transform/1col/image.png'),
  ('max_verstappen',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/M/MAXVER01_Max_Verstappen/maxver01.png.transform/1col/image.png'),
  ('gabriel_bortoleto','https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/G/GABBOR01_Gabriel_Bortoleto/gabbor01.png.transform/1col/image.png'),
  ('isack_hadjar',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/I/ISAHAD01_Isack_Hadjar/isahad01.png.transform/1col/image.png'),
  ('pierre_gasly',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/P/PIEGAS01_Pierre_Gasly/piegas01.png.transform/1col/image.png'),
  ('sergio_perez',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/S/SERPER01_Sergio_Perez/serper01.png.transform/1col/image.png'),
  ('kimi_antonelli',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/K/ANDANT01_Kimi_Antonelli/andant01.png.transform/1col/image.png'),
  ('fernando_alonso',  'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/F/FERALO01_Fernando_Alonso/feralo01.png.transform/1col/image.png'),
  ('charles_leclerc',  'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/C/CHALEC01_Charles_Leclerc/chalec01.png.transform/1col/image.png'),
  ('lance_stroll',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/L/LANSTR01_Lance_Stroll/lanstr01.png.transform/1col/image.png'),
  ('alex_albon',       'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/A/ALEALB01_Alexander_Albon/alealb01.png.transform/1col/image.png'),
  ('nico_hulkenberg',  'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/N/NICHUL01_Nico_Hulkenberg/nichul01.png.transform/1col/image.png'),
  ('liam_lawson',      'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/L/LIALAW01_Liam_Lawson/lialaw01.png.transform/1col/image.png'),
  ('esteban_ocon',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/E/ESTOCO01_Esteban_Ocon/estoco01.png.transform/1col/image.png'),
  ('arvid_lindblad',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/A/ARVLIN01_Arvid_Lindblad/arvlin01.png.transform/1col/image.png'),
  ('franco_colapinto', 'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/F/FRACOL01_Franco_Colapinto/fracol01.png.transform/1col/image.png'),
  ('lewis_hamilton',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/L/LEWHAM01_Lewis_Hamilton/lewham01.png.transform/1col/image.png'),
  ('carlos_sainz',     'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/C/CARSAI01_Carlos_Sainz/carsai01.png.transform/1col/image.png'),
  ('george_russell',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/G/GEORUS01_George_Russell/georus01.png.transform/1col/image.png'),
  ('valtteri_bottas',  'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/V/VALBOT01_Valtteri_Bottas/valbot01.png.transform/1col/image.png'),
  ('oscar_piastri',    'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/O/OSCPIA01_Oscar_Piastri/oscpia01.png.transform/1col/image.png'),
  ('oliver_bearman',   'https://media.formula1.com/d_driver_fallback_image.png/content/dam/fom-website/drivers/O/OLIBEA01_Oliver_Bearman/olibea01.png.transform/1col/image.png')
) AS v(id, url)
WHERE public.drivers.id = v.id;

-- =============================================================================
-- 4. SEED OFFICIAL 2027 F1 CALENDAR (24 RACES, 10 SPRINTS)
-- =============================================================================

INSERT INTO public.races (id, season, round, race_name, country, city, race_date, qualifying_date, is_sprint, status, results_fetched, qualifying_fetched)
VALUES
  ('bahrain_2027',       2027,  1, 'Bahrain Grand Prix',       'Bahrain',       'Sakhir',            '2027-03-14', '2027-03-13T16:00:00Z', true,  'scheduled', false, false),
  ('saudi_arabia_2027',  2027,  2, 'Saudi Arabian Grand Prix', 'Saudi Arabia',  'Jeddah',            '2027-03-21', '2027-03-20T17:00:00Z', false, 'scheduled', false, false),
  ('australia_2027',     2027,  3, 'Australian Grand Prix',    'Australia',     'Melbourne',         '2027-04-04', '2027-04-03T05:00:00Z', true,  'scheduled', false, false),
  ('japan_2027',         2027,  4, 'Japanese Grand Prix',      'Japan',         'Suzuka',            '2027-04-11', '2027-04-10T06:00:00Z', true,  'scheduled', false, false),
  ('china_2027',         2027,  5, 'Chinese Grand Prix',       'China',         'Shanghai',          '2027-04-18', '2027-04-17T07:00:00Z', false, 'scheduled', false, false),
  ('miami_2027',         2027,  6, 'Miami Grand Prix',         'United States', 'Miami',             '2027-05-02', '2027-05-01T20:00:00Z', false, 'scheduled', false, false),
  ('canada_2027',        2027,  7, 'Canadian Grand Prix',      'Canada',        'Montreal',          '2027-05-23', '2027-05-22T20:00:00Z', true,  'scheduled', false, false),
  ('monaco_2027',        2027,  8, 'Monaco Grand Prix',        'Monaco',        'Monte Carlo',       '2027-06-06', '2027-06-05T14:00:00Z', true,  'scheduled', false, false),
  ('portugal_2027',      2027,  9, 'Portuguese Grand Prix',    'Portugal',      'Portimão',          '2027-06-20', '2027-06-19T14:00:00Z', false, 'scheduled', false, false),
  ('great_britain_2027', 2027, 10, 'British Grand Prix',       'Great Britain', 'Silverstone',       '2027-07-04', '2027-07-03T14:00:00Z', true,  'scheduled', false, false),
  ('austria_2027',       2027, 11, 'Austrian Grand Prix',      'Austria',       'Spielberg',         '2027-07-11', '2027-07-10T14:00:00Z', false, 'scheduled', false, false),
  ('belgium_2027',       2027, 12, 'Belgian Grand Prix',       'Belgium',       'Spa-Francorchamps', '2027-07-25', '2027-07-24T14:00:00Z', false, 'scheduled', false, false),
  ('hungary_2027',       2027, 13, 'Hungarian Grand Prix',     'Hungary',       'Budapest',          '2027-08-01', '2027-07-31T14:00:00Z', false, 'scheduled', false, false),
  ('italy_2027',         2027, 14, 'Italian Grand Prix',       'Italy',         'Monza',             '2027-09-05', '2027-09-04T14:00:00Z', true,  'scheduled', false, false),
  ('spain_2027',         2027, 15, 'Spanish Grand Prix',       'Spain',         'Madrid',            '2027-09-12', '2027-09-11T14:00:00Z', false, 'scheduled', false, false),
  ('azerbaijan_2027',    2027, 16, 'Azerbaijan Grand Prix',    'Azerbaijan',    'Baku',              '2027-09-26', '2027-09-25T12:00:00Z', false, 'scheduled', false, false),
  ('turkey_2027',        2027, 17, 'Turkish Grand Prix',       'Turkey',        'Istanbul',          '2027-10-03', '2027-10-02T12:00:00Z', false, 'scheduled', false, false),
  ('singapore_2027',     2027, 18, 'Singapore Grand Prix',     'Singapore',     'Singapore',         '2027-10-10', '2027-10-09T13:00:00Z', false, 'scheduled', false, false),
  ('usa_2027',           2027, 19, 'United States Grand Prix', 'United States', 'Austin',            '2027-10-24', '2027-10-23T22:00:00Z', false, 'scheduled', false, false),
  ('mexico_2027',        2027, 20, 'Mexico City Grand Prix',   'Mexico',        'Mexico City',       '2027-10-31', '2027-10-30T21:00:00Z', false, 'scheduled', false, false),
  ('brazil_2027',        2027, 21, 'São Paulo Grand Prix',     'Brazil',        'São Paulo',         '2027-11-07', '2027-11-06T18:00:00Z', true,  'scheduled', false, false),
  ('las_vegas_2027',     2027, 22, 'Las Vegas Grand Prix',     'United States', 'Las Vegas',         '2027-11-20', '2027-11-20T04:00:00Z', false, 'scheduled', false, false),
  ('qatar_2027',         2027, 23, 'Qatar Grand Prix',         'Qatar',         'Lusail',            '2027-12-05', '2027-12-04T17:00:00Z', true,  'scheduled', false, false),
  ('abu_dhabi_2027',     2027, 24, 'Abu Dhabi Grand Prix',     'UAE',           'Abu Dhabi',         '2027-12-12', '2027-12-11T14:00:00Z', true,  'scheduled', false, false)
ON CONFLICT (id) DO NOTHING;
