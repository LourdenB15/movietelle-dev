import { pool } from "../db.js";
import { withTransaction } from "../db/with-transaction.js";

export type TenancyMemberRole = "owner" | "admin" | "staff";

export type OrganizationMemberRow = {
  user_id: string;
  role: TenancyMemberRole;
  member_email: string | null;
  created_at: Date;
  staff_payload: unknown;
};

export async function findOrganizationMemberRole(
  userId: string,
  organizationId: string,
): Promise<TenancyMemberRole | null> {
  const result = await pool.query<{ role: TenancyMemberRole }>(
    `SELECT role FROM organization_members
     WHERE user_id = $1 AND organization_id = $2`,
    [userId, organizationId],
  );
  return result.rows[0]?.role ?? null;
}

export async function upsertOrganizationMember(
  userId: string,
  organizationId: string,
  role: TenancyMemberRole,
): Promise<void> {
  await pool.query(
    `INSERT INTO organization_members (user_id, organization_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, organization_id) DO UPDATE SET role = EXCLUDED.role`,
    [userId, organizationId, role],
  );
}

export async function countOrganizationOwners(
  organizationId: string,
): Promise<number> {
  const result = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM organization_members
     WHERE organization_id = $1 AND role = 'owner'`,
    [organizationId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

export async function findOrganizationMembersWithProfiles(
  organizationId: string,
): Promise<OrganizationMemberRow[]> {
  const result = await pool.query<OrganizationMemberRow>(
    `SELECT m.user_id, m.role, m.member_email, m.created_at, sp.payload AS staff_payload
     FROM organization_members m
     LEFT JOIN staff_profiles sp ON sp.user_id = m.user_id
     WHERE m.organization_id = $1
     ORDER BY
       CASE m.role
         WHEN 'owner' THEN 0
         WHEN 'admin' THEN 1
         ELSE 2
       END,
       m.created_at`,
    [organizationId],
  );
  return result.rows;
}

export async function updateOrganizationMemberRole(
  targetUserId: string,
  organizationId: string,
  role: TenancyMemberRole,
): Promise<void> {
  await pool.query(
    `UPDATE organization_members SET role = $3
     WHERE user_id = $1 AND organization_id = $2`,
    [targetUserId, organizationId, role],
  );
}

/**
 * Atomically checks owner count under a row lock so concurrent owner demotions
 * cannot leave an organization with zero owners.
 */
export async function updateOrganizationMemberRoleLocked(input: {
  targetUserId: string;
  organizationId: string;
  role: TenancyMemberRole;
}): Promise<"updated" | "not_found" | "last_owner"> {
  return withTransaction(async (client) => {
    const owners = await client.query<{ user_id: string }>(
      `SELECT user_id FROM organization_members
       WHERE organization_id = $1 AND role = 'owner'
       FOR UPDATE`,
      [input.organizationId],
    );
    const target = await client.query<{ role: TenancyMemberRole }>(
      `SELECT role FROM organization_members
       WHERE user_id = $1 AND organization_id = $2
       FOR UPDATE`,
      [input.targetUserId, input.organizationId],
    );
    const currentRole = target.rows[0]?.role;
    if (!currentRole) {
      return "not_found";
    }
    if (
      currentRole === "owner" &&
      input.role !== "owner" &&
      owners.rows.length <= 1
    ) {
      return "last_owner";
    }
    await client.query(
      `UPDATE organization_members SET role = $3
       WHERE user_id = $1 AND organization_id = $2`,
      [input.targetUserId, input.organizationId, input.role],
    );
    return "updated";
  });
}

export async function deleteOrganizationMember(
  targetUserId: string,
  organizationId: string,
): Promise<void> {
  await pool.query(
    `DELETE FROM organization_members
     WHERE user_id = $1 AND organization_id = $2`,
    [targetUserId, organizationId],
  );
}

/**
 * Atomically checks owner count under a row lock before removing a member so
 * concurrent owner removals cannot leave an organization with zero owners.
 */
export async function deleteOrganizationMemberLocked(input: {
  targetUserId: string;
  organizationId: string;
}): Promise<"removed" | "not_found" | "last_owner"> {
  return withTransaction(async (client) => {
    const owners = await client.query<{ user_id: string }>(
      `SELECT user_id FROM organization_members
       WHERE organization_id = $1 AND role = 'owner'
       FOR UPDATE`,
      [input.organizationId],
    );
    const target = await client.query<{ role: TenancyMemberRole }>(
      `SELECT role FROM organization_members
       WHERE user_id = $1 AND organization_id = $2
       FOR UPDATE`,
      [input.targetUserId, input.organizationId],
    );
    const currentRole = target.rows[0]?.role;
    if (!currentRole) {
      return "not_found";
    }
    if (currentRole === "owner" && owners.rows.length <= 1) {
      return "last_owner";
    }
    await client.query(
      `DELETE FROM organization_members
       WHERE user_id = $1 AND organization_id = $2`,
      [input.targetUserId, input.organizationId],
    );
    return "removed";
  });
}

export async function organizationMemberExistsByEmail(
  organizationId: string,
  email: string,
): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM organization_members m
     WHERE m.organization_id = $1
       AND (
         lower(m.member_email) = $2
         OR m.user_id IN (
           SELECT user_id FROM staff_profiles
           WHERE lower(payload->>'email') = $2
         )
       )`,
    [organizationId, email],
  );
  return Boolean(result.rowCount);
}

export type UserMembershipRow = {
  organization_id: string;
  slug: string;
  role: string;
  payload: { name?: string };
};

export async function findUserMembershipRows(
  userId: string,
): Promise<UserMembershipRow[]> {
  const result = await pool.query<UserMembershipRow>(
    `SELECT m.organization_id, m.role, o.slug, o.payload
     FROM organization_members m
     JOIN organizations o ON o.id = m.organization_id
     WHERE m.user_id = $1
     ORDER BY m.created_at ASC, o.slug`,
    [userId],
  );
  return result.rows;
}
