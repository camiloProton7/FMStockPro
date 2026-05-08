-- =============================================================================
-- StockPro - Telegram Bot Integration
-- feat: add Telegram bot for remote inventory management
-- =============================================================================

-- Table: link Telegram users to StockPro auth.users
CREATE TABLE public.telegram_users (
    telegram_id       BIGINT PRIMARY KEY,
    chat_id           BIGINT NOT NULL,
    user_id           UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    verification_code TEXT UNIQUE,
    is_linked         BOOLEAN NOT NULL DEFAULT false,
    subscribed_alerts BOOLEAN NOT NULL DEFAULT true,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    linked_at         TIMESTAMPTZ
);

CREATE INDEX idx_telegram_users_user_id ON public.telegram_users(user_id);

-- RLS: only service_role can access (bot uses service_role)
ALTER TABLE public.telegram_users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access on telegram_users"
    ON public.telegram_users FOR ALL TO service_role
    USING (true) WITH CHECK (true);

-- Function: generate a random 6-digit verification code
CREATE OR REPLACE FUNCTION public.generate_verification_code()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
    code TEXT;
BEGIN
    code := LPAD(FLOOR(random() * 999999)::TEXT, 6, '0');
    RETURN code;
END;
$$;
