from hashlib import sha256
from uuid import UUID, uuid4

from fastapi import HTTPException
from sqlalchemy import Connection, text


def claim_request(
    db: Connection,
    organization: UUID,
    actor: UUID,
    operation: str,
    key: UUID,
    payload: str,
) -> tuple[UUID, bool]:
    fingerprint = sha256(payload.encode()).hexdigest()
    params = {
        "org": organization,
        "actor": actor,
        "operation": operation,
        "key": key,
        "hash": fingerprint,
        "result": uuid4(),
    }
    created = db.execute(
        text("""
            INSERT INTO idempotency_records
                (organization_id, actor_id, operation, request_key, request_hash, result_id, expires_at)
            VALUES (:org, :actor, :operation, :key, :hash, :result, now() + interval '7 days')
            ON CONFLICT (organization_id, actor_id, operation, request_key)
            DO UPDATE SET request_hash = EXCLUDED.request_hash, result_id = EXCLUDED.result_id,
                          expires_at = EXCLUDED.expires_at
            WHERE idempotency_records.expires_at <= now()
            RETURNING result_id
        """),
        params,
    ).scalar_one_or_none()
    if created is not None:
        return created, True
    previous = (
        db.execute(
            text("""
            SELECT request_hash, result_id FROM idempotency_records
            WHERE organization_id = :org AND actor_id = :actor
              AND operation = :operation AND request_key = :key
        """),
            params,
        )
        .mappings()
        .one()
    )
    if previous["request_hash"] != fingerprint:
        raise HTTPException(
            409, "This request key has already been used with different details."
        )
    return previous["result_id"], False
