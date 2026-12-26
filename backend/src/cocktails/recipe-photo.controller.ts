import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/decorators/current-user-id.decorator';
import { SessionGuard } from '../auth/guards/session.guard';
import { PrismaService } from '../database/prisma.service';
import { Prisma } from '../generated/prisma/client';
import { WorkspaceAccessService } from '../workspaces/workspace-access.service';

@Controller()
@UseGuards(SessionGuard)
export class RecipePhotoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: WorkspaceAccessService,
  ) {}

  @Get('cocktails/id/:id/photo')
  @Header('X-Content-Type-Options', 'nosniff')
  async personal(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const workspace = await this.prisma.workspace.findUnique({
      where: { personalOwnerId: userId },
      select: { id: true },
    });
    if (!workspace) throw new NotFoundException('Photo unavailable.');
    return this.photo(this.prisma, workspace.id, id);
  }

  @Get('workspaces/:workspaceId/cocktails/id/:id/photo')
  @Header('X-Content-Type-Options', 'nosniff')
  shared(
    @CurrentUserId() userId: string,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.access.shared(userId, workspaceId, (tx) =>
      this.photo(tx, workspaceId, id),
    );
  }

  private async photo(
    tx: Pick<Prisma.TransactionClient, 'cocktailPhoto'>,
    workspaceId: string,
    id: string,
  ) {
    const photo = await tx.cocktailPhoto.findFirst({
      where: {
        cocktailId: id.toLowerCase(),
        cocktail: { workspaceId, deletedAt: null },
      },
      select: { jpeg: true },
    });
    if (!photo) throw new NotFoundException('Photo unavailable.');
    return new StreamableFile(Buffer.from(photo.jpeg), { type: 'image/jpeg' });
  }
}
