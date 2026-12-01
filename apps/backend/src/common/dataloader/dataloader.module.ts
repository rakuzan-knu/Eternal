import { CassandraModule } from '../cassandra/cassandra.module';
import { Global, Module } from '@nestjs/common';
import { DataLoaderRepository } from './dataloader.repository';
import { DataLoaderService } from './dataloader.service';

@Global()
@Module({
  imports: [CassandraModule],
  providers: [DataLoaderRepository, DataLoaderService],
  exports: [DataLoaderService],
})
export class DataLoaderModule {}
