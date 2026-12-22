# --- Champs KYC et sécurité pour l'inscription complète

# --- !Ups

ALTER TABLE app_users ADD (
  phone             VARCHAR2(30),
  birth_date        DATE,
  birth_place       VARCHAR2(120),
  nationality       VARCHAR2(80),
  country           VARCHAR2(80),
  city              VARCHAR2(100),
  address           VARCHAR2(255),
  profession        VARCHAR2(120),
  funds_source      VARCHAR2(120),
  id_type           VARCHAR2(30),
  id_number_hash    VARCHAR2(64),
  id_number_masked  VARCHAR2(40),
  id_issue_date     DATE,
  id_expiry_date    DATE,
  id_front_path     VARCHAR2(255),
  id_back_path      VARCHAR2(255),
  selfie_path       VARCHAR2(255),
  pin_hash          VARCHAR2(100),
  kyc_status        VARCHAR2(20) DEFAULT 'PENDING' NOT NULL,
  terms_accepted_at TIMESTAMP
);

ALTER TABLE app_users ADD CONSTRAINT uq_users_id_hash UNIQUE (id_number_hash);
ALTER TABLE app_users ADD CONSTRAINT ck_users_kyc_status CHECK (kyc_status IN ('PENDING', 'VERIFIED', 'REJECTED'));
ALTER TABLE app_users ADD CONSTRAINT ck_users_id_type CHECK (id_type IS NULL OR id_type IN ('CNI', 'PASSPORT', 'RESIDENCE_CARD', 'DRIVER_LICENSE'));

# --- !Downs

ALTER TABLE app_users DROP CONSTRAINT ck_users_id_type;
ALTER TABLE app_users DROP CONSTRAINT ck_users_kyc_status;
ALTER TABLE app_users DROP CONSTRAINT uq_users_id_hash;

ALTER TABLE app_users DROP (
  phone,
  birth_date,
  birth_place,
  nationality,
  country,
  city,
  address,
  profession,
  funds_source,
  id_type,
  id_number_hash,
  id_number_masked,
  id_issue_date,
  id_expiry_date,
  id_front_path,
  id_back_path,
  selfie_path,
  pin_hash,
  kyc_status,
  terms_accepted_at
);
