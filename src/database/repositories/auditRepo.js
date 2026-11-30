import { getDb } from '../database';
import { newId } from '../../utils/id';
import { localIso } from '../../utils/date';

// db হলো সংযোগ বা চলমান transaction অবজেক্ট (runAsync থাকলেই হবে)
export async function writeAudit(db, entityType, entityId, action, oldValue, newValue) {
  await db.runAsync(
    `INSERT INTO audit_logs (id, entity_type, entity_id, action, old_value, new_value, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      newId('aud'),
      entityType,
      entityId,
      action,
      oldValue == null ? null : JSON.stringify(oldValue),
      newValue == null ? null : JSON.stringify(newValue),
      localIso(),
    ]
  );
}

export async function listAudit(entityType, entityId) {
  const db = await getDb();
  return db.getAllAsync(
    `SELECT * FROM audit_logs WHERE entity_type = ? AND entity_id = ?
     ORDER BY created_at DESC, id DESC`,
    [entityType, entityId]
  );
}
