import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

const BATCH_SIZE = 500;

export type SoftDeletedModel = 'post' | 'comment' | 'reel';

@Injectable()
export class RetentionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async purgeSoftDeleted(model: SoftDeletedModel, cutoff: Date): Promise<number> {
    const where = { deletedAt: { lt: cutoff } };
    const rows =
      model === 'post'
        ? await this.prisma.post.findMany({ where, select: { id: true }, take: BATCH_SIZE })
        : model === 'comment'
          ? await this.prisma.comment.findMany({ where, select: { id: true }, take: BATCH_SIZE })
          : await this.prisma.reel.findMany({ where, select: { id: true }, take: BATCH_SIZE });
    if (rows.length === 0) return 0;
    const ids = rows.map((row) => row.id);
    const scoped = { id: { in: ids }, deletedAt: { lt: cutoff } };
    const result =
      model === 'post'
        ? await this.prisma.post.deleteMany({ where: scoped })
        : model === 'comment'
          ? await this.prisma.comment.deleteMany({ where: scoped })
          : await this.prisma.reel.deleteMany({ where: scoped });
    return result.count;
  }
}
