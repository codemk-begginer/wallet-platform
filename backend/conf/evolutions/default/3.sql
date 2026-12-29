# --- Rôle administrateur et revue KYC

# --- !Ups

ALTER TABLE app_users ADD (
  role                 VARCHAR2(20) DEFAULT 'USER' NOT NULL,
  kyc_reviewed_at      TIMESTAMP,
  kyc_reviewed_by      NUMBER,
  kyc_rejection_reason VARCHAR2(255)
);

ALTER TABLE app_users ADD CONSTRAINT ck_users_role CHECK (role IN ('USER', 'ADMIN'));
ALTER TABLE app_users ADD CONSTRAINT fk_users_kyc_reviewer FOREIGN KEY (kyc_reviewed_by) REFERENCES app_users(id);

ALTER TABLE wallets ADD blocked_by_admin NUMBER(1) DEFAULT 0 NOT NULL;

CREATE INDEX ix_tx_created ON wallet_transactions(created_at);
CREATE INDEX ix_audit_created ON audit_logs(created_at);

# --- !Downs

DROP INDEX ix_audit_created;
DROP INDEX ix_tx_created;
ALTER TABLE wallets DROP COLUMN blocked_by_admin;
ALTER TABLE app_users DROP CONSTRAINT fk_users_kyc_reviewer;
ALTER TABLE app_users DROP CONSTRAINT ck_users_role;
ALTER TABLE app_users DROP (role, kyc_reviewed_at, kyc_reviewed_by, kyc_rejection_reason);
