import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { lockOrganizationWorkspace } from '../database/lock-organization-workspace';
import { PrismaService } from '../database/prisma.service';
import { WorkspaceAccessService } from '../workspaces/workspace-access.service';
import { Prisma } from '../generated/prisma/client';
import {
  CocktailLifecycleDto,
  ListTrashDto,
} from './dto/cocktail-lifecycle.dto';
import {
  requireVersion,
  requireVersionCapacity,
} from './organization/organization-preconditions';

const lifecycleSelect = {
  id: true,
  slug: true,
  name: true,
  contentVersion: true,
  organizationVersion: true,
  deletedAt: true,
  restoreUntil: true,
} satisfies Prisma.CocktailSelect;
type Lifecycle = Prisma.CocktailGetPayload<{ select: typeof lifecycleSelect }>;

@Injectable()
export class CocktailLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceAccessService,
  ) {}

  private async workspaceId(userId: string) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { personalOwnerId: userId },
      select: { id: true },
    });
    if (!workspace)
      throw new NotFoundException('Personal workspace unavailable.');
    return workspace.id;
  }

  private async record(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    id: string,
  ) {
    const row = await tx.cocktail.findUnique({
      where: { workspaceId_id: { workspaceId, id } },
      select: lifecycleSelect,
    });
    if (!row) throw new NotFoundException('Recipe not found.');
    return row;
  }

  private async now(tx: Prisma.TransactionClient) {
    const [clock] = await tx.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`;
    return clock.now;
  }

  private project(row: Lifecycle, now: Date) {
    return {
      ...row,
      canRestore: row.restoreUntil !== null && row.restoreUntil > now,
    };
  }

  async get(userId: string, id: string, sharedId?: string) {
    const read = async (tx: Prisma.TransactionClient, workspaceId: string) => {
      const row = await this.record(tx, workspaceId, id);
      return this.project(row, await this.now(tx));
    };
    if (sharedId)
      return this.access.shared(userId, sharedId, async (tx, context) => ({
        ...(await read(tx, sharedId)),
        accessVersion: context.accessVersion,
      }));
    const workspaceId = await this.workspaceId(userId);
    return this.prisma.$transaction((tx) => read(tx, workspaceId));
  }

  async list(userId: string, query: ListTrashDto, sharedId?: string) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const read = async (tx: Prisma.TransactionClient, workspaceId: string) => {
      const where = { workspaceId, deletedAt: { not: null } };
      const total = await tx.cocktail.count({ where });
      const rows = await tx.cocktail.findMany({
        where,
        select: lifecycleSelect,
        orderBy: [{ deletedAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      const now = await this.now(tx);
      return {
        items: rows.map((row) => this.project(row, now)),
        total,
        page,
        pageSize,
      };
    };
    if (sharedId)
      return this.access.shared(userId, sharedId, (tx) => read(tx, sharedId));
    const workspaceId = await this.workspaceId(userId);
    return this.prisma.$transaction((tx) => read(tx, workspaceId), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }

  async transition(
    userId: string,
    id: string,
    dto: CocktailLifecycleDto,
    restore: boolean,
    shared?: { id: string; expectedAccessVersion?: number | null },
  ) {
    const change = async (
      tx: Prisma.TransactionClient,
      workspaceId: string,
    ) => {
      // Take the recipe row lock before evaluating the wall clock, including waits
      // caused by database maintenance or any writer outside the workspace protocol.
      await this.lockRecipe(tx, workspaceId, id);
      const current = await this.record(tx, workspaceId, id);
      requireVersion(current.contentVersion, dto?.expectedContentVersion);
      requireVersion(
        current.organizationVersion,
        dto?.expectedOrganizationVersion,
      );
      if ((current.deletedAt === null) === restore)
        return this.project(current, await this.now(tx));
      requireVersionCapacity(current.contentVersion);
      requireVersionCapacity(current.organizationVersion);
      if (restore) {
        const count = await tx.$executeRaw`UPDATE "Cocktail" SET
          "deletedAt"=NULL, "restoreUntil"=NULL, "updatedAt"=clock_timestamp() AT TIME ZONE 'UTC',
          "contentVersion"="contentVersion"+1, "organizationVersion"="organizationVersion"+1
          WHERE "id"=${id} AND "workspaceId"=${workspaceId}
          AND "restoreUntil">clock_timestamp()`;
        if (count !== 1)
          throw new ConflictException(
            'The recovery period has expired. No data was erased.',
          );
      } else {
        await tx.$executeRaw`WITH instant AS MATERIALIZED (
          SELECT clock_timestamp()::timestamptz(3) AS value
        ) UPDATE "Cocktail" SET "deletedAt"=instant.value,
          "restoreUntil"=((instant.value AT TIME ZONE 'UTC') + INTERVAL '30 days') AT TIME ZONE 'UTC',
          "contentVersion"="contentVersion"+1, "organizationVersion"="organizationVersion"+1
          , "updatedAt"=instant.value AT TIME ZONE 'UTC'
          FROM instant WHERE "id"=${id} AND "workspaceId"=${workspaceId}`;
      }
      return this.project(
        await this.record(tx, workspaceId, id),
        await this.now(tx),
      );
    };
    if (shared)
      return this.access.shared(
        userId,
        shared.id,
        (tx) => change(tx, shared.id),
        shared,
      );
    const workspaceId = await this.workspaceId(userId);
    return this.prisma.$transaction(async (tx) => {
      await lockOrganizationWorkspace(tx, workspaceId);
      return change(tx, workspaceId);
    });
  }
  async purge(
    userId: string,
    id: string,
    dto: CocktailLifecycleDto,
    shared?: { id: string; expectedAccessVersion?: number | null },
  ): Promise<void> {
    const remove = async (
      tx: Prisma.TransactionClient,
      workspaceId: string,
    ) => {
      await this.lockRecipe(tx, workspaceId, id);
      const current = await this.record(tx, workspaceId, id);
      requireVersion(current.contentVersion, dto.expectedContentVersion);
      requireVersion(
        current.organizationVersion,
        dto.expectedOrganizationVersion,
      );
      if (current.deletedAt === null)
        throw new ConflictException(
          'Only a recipe in the trash can be purged.',
        );
      await this.erase(tx, workspaceId, current);
    };
    if (shared) {
      await this.access.shared(
        userId,
        shared.id,
        (tx) => remove(tx, shared.id),
        {
          ...shared,
          managerOnly: true,
        },
      );
      return;
    }
    const workspaceId = await this.workspaceId(userId);
    await this.prisma.$transaction(async (tx) => {
      await lockOrganizationWorkspace(tx, workspaceId);
      await remove(tx, workspaceId);
    });
  }

  /** For the maintenance command. The first query only selects candidates. */
  async purgeExpired(): Promise<number> {
    const candidates = await this.prisma.$queryRaw<
      { workspaceId: string; id: string }[]
    >`
      SELECT "workspaceId", "id" FROM "Cocktail"
      WHERE "deletedAt" IS NOT NULL AND "restoreUntil" <= clock_timestamp()
      ORDER BY "restoreUntil", "id" LIMIT 100
    `;
    let count = 0;
    for (const { workspaceId, id } of candidates) {
      count += await this.prisma.$transaction(async (tx) => {
        const scope = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Workspace" WHERE "id"=${workspaceId} FOR NO KEY UPDATE
        `;
        if (!scope.length) return 0;
        await this.lockRecipe(tx, workspaceId, id);
        const row = await tx.cocktail.findUnique({
          where: { workspaceId_id: { workspaceId, id } },
          select: lifecycleSelect,
        });
        if (
          !row?.deletedAt ||
          !row.restoreUntil ||
          row.restoreUntil > (await this.now(tx))
        )
          return 0;
        await this.erase(tx, workspaceId, row);
        return 1;
      });
    }
    return count;
  }

  private async lockRecipe(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    id: string,
  ) {
    await tx.$queryRaw`SELECT "id" FROM "Cocktail" WHERE "id"=${id} AND "workspaceId"=${workspaceId} FOR UPDATE`;
  }

  private async erase(
    tx: Prisma.TransactionClient,
    workspaceId: string,
    row: Lifecycle,
  ) {
    await tx.cocktailRetiredSlug.create({
      data: { workspaceId, slug: row.slug },
    });
    await tx.cocktail.delete({
      where: { workspaceId_id: { workspaceId, id: row.id } },
    });
  }
}
