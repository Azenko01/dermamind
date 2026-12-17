import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PrismaClient } from '../../apps/api/src/generated/prisma/client';
import { TEAM_PREFIX, type TeamResult } from './team';
import { renderTeamReport } from './team-report';

/** Writes data/team-products-report.md with the photos attached at this moment. */
export async function saveTeamReport(
  prisma: PrismaClient,
  root: string,
  results: readonly TeamResult[],
): Promise<void> {
  const rows = await prisma.product.findMany({
    where: { sourceUrl: { startsWith: TEAM_PREFIX } },
    select: { id: true, ownImage: true, ownLabelImage: true },
  });
  const photos = new Map(
    rows.map((r) => [r.id, { front: r.ownImage !== null, label: r.ownLabelImage !== null }]),
  );
  writeFileSync(resolve(root, 'data/team-products-report.md'), renderTeamReport(results, photos));
}
