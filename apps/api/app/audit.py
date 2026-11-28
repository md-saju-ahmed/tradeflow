import json
from uuid import UUID, uuid4

from sqlalchemy import Connection, text


def record_audit(
    db: Connection,
    org: UUID,
    user: UUID,
    action: str,
    entity_type: str,
    entity_id: UUID,
    metadata: dict[str, str] | None = None,
) -> None:
    db.execute(
        text("""
            INSERT INTO audit_logs
                (id, organization_id, actor_id, action, entity_type, entity_id, metadata)
            VALUES (:id, :org, :actor, :action, :kind, :entity, CAST(:metadata AS jsonb))
        """),
        {
            "id": uuid4(),
            "org": org,
            "actor": user,
            "action": action,
            "kind": entity_type,
            "entity": entity_id,
            "metadata": json.dumps(metadata or {}),
        },
    )
