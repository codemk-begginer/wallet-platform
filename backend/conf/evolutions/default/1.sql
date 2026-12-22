# --- Schéma initial du portefeuille électronique

# --- !Ups

CREATE SEQUENCE app_users_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE wallets_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE wallet_tx_seq START WITH 1 INCREMENT BY 1 NOCACHE;
CREATE SEQUENCE audit_logs_seq START WITH 1 INCREMENT BY 1 NOCACHE;

CREATE TABLE app_users (
  id            NUMBER PRIMARY KEY,
  email         VARCHAR2(255) NOT NULL,
  full_name     VARCHAR2(150) NOT NULL,
  password_hash VARCHAR2(100) NOT NULL,
  created_at    TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT uq_users_email UNIQUE (email)
);

CREATE TABLE wallets (
  id                    NUMBER PRIMARY KEY,
  user_id               NUMBER NOT NULL,
  name                  VARCHAR2(100) NOT NULL,
  currency              VARCHAR2(3) DEFAULT 'XAF' NOT NULL,
  balance               NUMBER(19,2) DEFAULT 0 NOT NULL,
  per_transaction_limit NUMBER(19,2) NOT NULL,
  daily_limit           NUMBER(19,2) NOT NULL,
  status                VARCHAR2(20) DEFAULT 'ACTIVE' NOT NULL,
  created_at            TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT fk_wallets_user FOREIGN KEY (user_id) REFERENCES app_users(id),
  CONSTRAINT ck_wallets_balance CHECK (balance >= 0),
  CONSTRAINT ck_wallets_status CHECK (status IN ('ACTIVE', 'BLOCKED'))
);

CREATE INDEX ix_wallets_user ON wallets(user_id);

CREATE TABLE wallet_transactions (
  id               NUMBER PRIMARY KEY,
  reference        VARCHAR2(40) NOT NULL,
  tx_type          VARCHAR2(20) NOT NULL,
  source_wallet_id NUMBER,
  target_wallet_id NUMBER,
  amount           NUMBER(19,2) NOT NULL,
  currency         VARCHAR2(3) NOT NULL,
  status           VARCHAR2(20) NOT NULL,
  failure_reason   VARCHAR2(255),
  description      VARCHAR2(255),
  initiated_by     NUMBER NOT NULL,
  created_at       TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL,
  CONSTRAINT uq_tx_reference UNIQUE (reference),
  CONSTRAINT fk_tx_source FOREIGN KEY (source_wallet_id) REFERENCES wallets(id),
  CONSTRAINT fk_tx_target FOREIGN KEY (target_wallet_id) REFERENCES wallets(id),
  CONSTRAINT fk_tx_user FOREIGN KEY (initiated_by) REFERENCES app_users(id),
  CONSTRAINT ck_tx_type CHECK (tx_type IN ('DEPOSIT', 'WITHDRAWAL', 'TRANSFER')),
  CONSTRAINT ck_tx_status CHECK (status IN ('SUCCESS', 'FAILED')),
  CONSTRAINT ck_tx_amount CHECK (amount > 0)
);

CREATE INDEX ix_tx_source ON wallet_transactions(source_wallet_id, created_at);
CREATE INDEX ix_tx_target ON wallet_transactions(target_wallet_id, created_at);

CREATE TABLE audit_logs (
  id          NUMBER PRIMARY KEY,
  user_id     NUMBER,
  action      VARCHAR2(50) NOT NULL,
  entity_type VARCHAR2(50),
  entity_id   VARCHAR2(50),
  details     VARCHAR2(1000),
  ip_address  VARCHAR2(64),
  created_at  TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);

CREATE INDEX ix_audit_user ON audit_logs(user_id, created_at);

# --- !Downs

DROP TABLE audit_logs;
DROP TABLE wallet_transactions;
DROP TABLE wallets;
DROP TABLE app_users;
DROP SEQUENCE audit_logs_seq;
DROP SEQUENCE wallet_tx_seq;
DROP SEQUENCE wallets_seq;
DROP SEQUENCE app_users_seq;
