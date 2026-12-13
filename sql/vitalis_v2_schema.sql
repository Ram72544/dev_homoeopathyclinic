-- ============================================================================
-- VITALIS HOMOEOPATHIC REPERTORY & MATERIA MEDICA DATABASE
-- Production PostgreSQL + pgvector DDL Schema (Version 2.0)
-- 4-Pillar Open-Data Architecture with Strict Deduplication & Taxonomy
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Canonical Medicines Table
CREATE TABLE IF NOT EXISTS medicines (
  remedy_id              VARCHAR(64) PRIMARY KEY,
  internal_id            INTEGER UNIQUE,
  standard_abbreviation  VARCHAR(64) NOT NULL UNIQUE,
  latin_name             VARCHAR(255) NOT NULL UNIQUE,
  common_names           JSONB NOT NULL DEFAULT '[]'::jsonb,
  kingdom_source         VARCHAR(32) CHECK (
                           kingdom_source IN (
                             'Plant',
                             'Mineral',
                             'Animal',
                             'Nosode',
                             'Sarcode',
                             'Fungi',
                             'Imponderabilia'
                           )
                         ),
  subkingdom             VARCHAR(96),
  botanical_family_apg4  VARCHAR(128),
  zoological_family      VARCHAR(128),
  periodic_metadata      JSONB,
  thermal_modality       VARCHAR(32) NOT NULL DEFAULT 'Unknown' CHECK (
                           thermal_modality IN ('Chilly', 'Hot', 'Ambithermal', 'Unknown')
                         ),
  miasms                 JSONB NOT NULL DEFAULT '[]'::jsonb,
  pharmacopoeia_status   VARCHAR(128) NOT NULL DEFAULT 'UNVERIFIED_EXTERNAL',
  verified_sources       JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_periodic_metadata_shape CHECK (
    periodic_metadata IS NULL OR (
      jsonb_typeof(periodic_metadata) = 'object'
      AND (
        periodic_metadata->>'series_row' IS NULL
        OR (periodic_metadata->>'series_row')::INT BETWEEN 1 AND 7
      )
      AND (
        periodic_metadata->>'group_column' IS NULL
        OR (periodic_metadata->>'group_column')::INT BETWEEN 1 AND 18
      )
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_medicines_kingdom ON medicines (kingdom_source, subkingdom);
CREATE INDEX IF NOT EXISTS idx_medicines_apg4 ON medicines (botanical_family_apg4) WHERE botanical_family_apg4 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_medicines_zoo ON medicines (zoological_family) WHERE zoological_family IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_medicines_periodic_row_col ON medicines (
  ((periodic_metadata->>'series_row')::INT),
  ((periodic_metadata->>'group_column')::INT)
) WHERE periodic_metadata IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_medicines_common_names_gin ON medicines USING GIN (common_names);

-- 2. Historical & Cross-Repertory Abbreviation Alias Resolution Table
CREATE TABLE IF NOT EXISTS remedy_aliases (
  alias_id            VARCHAR(96) PRIMARY KEY,
  alias_abbreviation  VARCHAR(96) NOT NULL UNIQUE,
  remedy_id           VARCHAR(64) NOT NULL REFERENCES medicines (remedy_id) ON DELETE CASCADE,
  source_convention   VARCHAR(64) NOT NULL DEFAULT 'OOREP',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remedy_aliases_remedy ON remedy_aliases (remedy_id);
CREATE INDEX IF NOT EXISTS idx_remedy_aliases_lower ON remedy_aliases (LOWER(alias_abbreviation));

-- 3. Unified Canonical Rubrics Hierarchy + Synonym & Semantic Vector Search Table
CREATE TABLE IF NOT EXISTS rubrics (
  rubric_id          VARCHAR(64) PRIMARY KEY,
  chapter            VARCHAR(64) NOT NULL,
  full_path          TEXT NOT NULL UNIQUE,
  parent_rubric_id   VARCHAR(64) REFERENCES rubrics (rubric_id) ON DELETE SET NULL,
  cross_references   JSONB NOT NULL DEFAULT '[]'::jsonb,
  search_synonyms    JSONB NOT NULL DEFAULT '[]'::jsonb,
  semantic_summary   TEXT NOT NULL DEFAULT '',
  embedding          VECTOR(1536),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rubrics_chapter ON rubrics (chapter);
CREATE INDEX IF NOT EXISTS idx_rubrics_parent ON rubrics (parent_rubric_id);
CREATE INDEX IF NOT EXISTS idx_rubrics_synonyms_gin ON rubrics USING GIN (search_synonyms);
CREATE INDEX IF NOT EXISTS idx_rubrics_fts_gin ON rubrics USING GIN (
  to_tsvector('english', COALESCE(full_path, '') || ' ' || COALESCE(semantic_summary, ''))
);
CREATE INDEX IF NOT EXISTS idx_rubrics_embedding_hnsw
  ON rubrics USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

-- 4. Multi-Source Verified Rubric-Remedy Mappings Table
CREATE TABLE IF NOT EXISTS rubric_remedy_mappings (
  mapping_id            VARCHAR(128) PRIMARY KEY,
  rubric_id             VARCHAR(64) NOT NULL REFERENCES rubrics (rubric_id) ON DELETE CASCADE,
  remedy_id             VARCHAR(64) NOT NULL REFERENCES medicines (remedy_id) ON DELETE CASCADE,
  grade                 SMALLINT NOT NULL CHECK (grade BETWEEN 1 AND 4),
  verification_sources  JSONB NOT NULL DEFAULT '[]'::jsonb,
  validation_notes      TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_rubric_remedy UNIQUE (rubric_id, remedy_id)
);

CREATE INDEX IF NOT EXISTS idx_rrm_rubric ON rubric_remedy_mappings (rubric_id, grade DESC);
CREATE INDEX IF NOT EXISTS idx_rrm_remedy ON rubric_remedy_mappings (remedy_id, grade DESC);
CREATE INDEX IF NOT EXISTS idx_rrm_sources_gin ON rubric_remedy_mappings USING GIN (verification_sources);
