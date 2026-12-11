import type { FeatureFlag, Prisma } from '@prisma/client';
import type { AuditEntry } from '../../access/audit.repository';

export const FEATURE_FLAGS_REPOSITORY = Symbol('FEATURE_FLAGS_REPOSITORY');

export interface IFeatureFlagsRepository {
  findAll(): Promise<FeatureFlag[]>;
  findByKey(key: string): Promise<FeatureFlag | null>;
  create(data: Prisma.FeatureFlagCreateInput): Promise<FeatureFlag>;
  update(key: string, data: Prisma.FeatureFlagUpdateInput): Promise<FeatureFlag>;
  delete(key: string): Promise<void>;
  findKillSwitches(): Promise<FeatureFlag[]>;
  setKillSwitch(
    input: {
      key: string;
      description: string;
      enabled: boolean;
      disabledMessage: string | null;
      updatedById: string;
    },
    audit: AuditEntry,
  ): Promise<{ before: FeatureFlag | null; after: FeatureFlag }>;
  createAudited(data: Prisma.FeatureFlagCreateInput, audit: AuditEntry): Promise<FeatureFlag>;
  updateAudited(
    key: string,
    data: Prisma.FeatureFlagUpdateInput,
    audit: AuditEntry,
  ): Promise<FeatureFlag>;
  deleteAudited(key: string, audit: AuditEntry): Promise<void>;
}
