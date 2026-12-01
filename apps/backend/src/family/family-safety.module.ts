import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { FamilySafeguardService } from './family-safeguard.service';
import { FamilyRepository } from './family.repository';

@Module({
  imports: [PrismaModule],
  providers: [FamilySafeguardService, FamilyRepository],
  exports: [FamilySafeguardService, FamilyRepository],
})
export class FamilySafetyModule {}
