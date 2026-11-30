"""Persist encrypted job payloads alongside business transactions."""

from alembic import op

revision = "0019_background_jobs"
down_revision = "0018_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE background_jobs (
            id uuid PRIMARY KEY,
            kind text NOT NULL CHECK (kind IN ('invitation', 'password_reset', 'exports', 'notifications')),
            payload text,
            status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'failed', 'expired')),
            attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 4),
            available_at timestamptz NOT NULL DEFAULT now(),
            expires_at timestamptz NOT NULL,
            published_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            finished_at timestamptz
        );
        CREATE INDEX background_jobs_due ON background_jobs (available_at)
            WHERE status = 'pending';
    """)


def downgrade() -> None:
    op.drop_table("background_jobs")
