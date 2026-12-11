ALTER TABLE business ADD COLUMN cancellation_notice_minutes integer NOT NULL DEFAULT 120
    CHECK (cancellation_notice_minutes BETWEEN 0 AND 43200);

CREATE TABLE app_account (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (email = lower(email)),
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('customer','professional','owner')),
    business_id bigint REFERENCES business,
    professional_id bigint UNIQUE,
    FOREIGN KEY (business_id, professional_id) REFERENCES professional (business_id, id),
    CHECK ((role = 'customer' AND business_id IS NULL AND professional_id IS NULL)
        OR (role = 'owner' AND business_id IS NOT NULL AND professional_id IS NULL)
        OR (role = 'professional' AND business_id IS NOT NULL AND professional_id IS NOT NULL))
);

CREATE TABLE refresh_session (
    token_hash bytea PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES app_account ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX appointments_by_customer ON appointment (customer_ref, starts_at);
