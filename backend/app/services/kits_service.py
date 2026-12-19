from typing import Any

from app.models.kit import KitResponse


def list_kits(db: Any) -> list[KitResponse]:
    """
    Return all active kits with their last reading timestamp.
    Joins kits with max(recorded_at) from readings.
    """
    rows = db.execute(
        """
        SELECT k.kit_id, k.name,
               MAX(r.recorded_at) AS last_seen
        FROM kits k
        LEFT JOIN readings r ON r.kit_id = k.kit_id
        WHERE k.is_active = 1
        GROUP BY k.kit_id, k.name
        ORDER BY k.kit_id
        """
    ).fetchall()

    return [
        KitResponse(kit_id=r[0], name=r[1], last_seen=r[2])
        for r in rows
    ]
