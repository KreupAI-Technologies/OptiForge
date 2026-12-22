import {
  Injectable,
  NotFoundException,
  BadRequestException,
  NotImplementedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { requireFields } from '../../../common/validation/require-fields';
import { probeTcp, resolveOutboundHost } from '../../../common/net/outbound-host';
import {
  MESIntegration,
  IntegrationStatus,
  IntegrationType,
} from '../entities/mes-integration.entity';

@Injectable()
export class MESIntegrationService {
  constructor(
    @InjectRepository(MESIntegration)
    private readonly mesIntegrationRepository: Repository<MESIntegration>,
  ) {}

  async create(createDto: Partial<MESIntegration>): Promise<MESIntegration> {
    requireFields(createDto, 'integrationCode');
    const existing = await this.mesIntegrationRepository.findOne({
      where: { integrationCode: createDto.integrationCode },
    });

    if (existing) {
      throw new BadRequestException(`MES Integration ${createDto.integrationCode} already exists`);
    }

    const integration = this.mesIntegrationRepository.create(createDto);
    return this.mesIntegrationRepository.save(integration);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: IntegrationStatus;
    integrationType?: IntegrationType;
  }): Promise<MESIntegration[]> {
    const query = this.mesIntegrationRepository.createQueryBuilder('integration');

    if (filters?.companyId) {
      query.andWhere('integration.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('integration.status = :status', { status: filters.status });
    }

    if (filters?.integrationType) {
      query.andWhere('integration.integrationType = :integrationType', {
        integrationType: filters.integrationType,
      });
    }

    query.orderBy('integration.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<MESIntegration> {
    const integration = await this.mesIntegrationRepository.findOne({ where: { id } });
    if (!integration) {
      throw new NotFoundException(`MES Integration with ID ${id} not found`);
    }
    return integration;
  }

  async update(id: string, updateDto: Partial<MESIntegration>): Promise<MESIntegration> {
    const integration = await this.findOne(id);
    Object.assign(integration, updateDto);
    return this.mesIntegrationRepository.save(integration);
  }

  async remove(id: string): Promise<void> {
    const integration = await this.findOne(id);
    if (integration.status === 'active') {
      throw new BadRequestException('Cannot delete active integration');
    }
    await this.mesIntegrationRepository.remove(integration);
  }

  async activate(id: string): Promise<MESIntegration> {
    const integration = await this.findOne(id);
    integration.status = 'active';
    integration.isActive = true;
    return this.mesIntegrationRepository.save(integration);
  }

  async deactivate(id: string): Promise<MESIntegration> {
    const integration = await this.findOne(id);
    integration.status = 'inactive';
    integration.isActive = false;
    return this.mesIntegrationRepository.save(integration);
  }

  /**
   * No protocol connector (OPC UA, MQTT, Modbus, ...) is installed yet, so a
   * sync cannot move any data. Say so instead of reporting a fake success.
   */
  async sync(id: string): Promise<never> {
    const integration = await this.findOne(id);

    if (integration.status !== 'active') {
      throw new BadRequestException('Integration is not active');
    }

    throw new NotImplementedException(
      `No ${integration.protocol} connector is installed, so ${integration.integrationName} cannot be synced yet`,
    );
  }

  /**
   * Checks that the configured host and port accept a TCP connection and
   * times the handshake. It proves the machine is reachable, not that the
   * protocol or credentials are right.
   */
  async testConnection(id: string): Promise<{
    integrationId: string;
    host: string;
    port: number;
    connectionStatus: 'reachable' | 'unreachable';
    latencyMs: number | null;
    error: string | null;
    testedAt: Date;
  }> {
    const integration = await this.findOne(id);
    const host = integration.connectionConfig?.host;
    const port = Number(integration.connectionConfig?.port);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new BadRequestException('Integration has no valid host and port configured');
    }
    const timeoutMs = Math.min(
      Math.max(Number(integration.connectionConfig?.timeout) || 5000, 500),
      15000,
    );

    const address = await resolveOutboundHost(host);
    const probe = await probeTcp(address, port, timeoutMs);
    const testedAt = new Date();

    if (!probe.reachable) {
      integration.errorCount = (integration.errorCount ?? 0) + 1;
      await this.mesIntegrationRepository.save(integration);
    }

    return {
      integrationId: integration.id,
      host,
      port,
      connectionStatus: probe.reachable ? 'reachable' : 'unreachable',
      latencyMs: probe.latencyMs,
      error: probe.error,
      testedAt,
    };
  }

  async getHealthMetrics(id: string): Promise<any> {
    const integration = await this.findOne(id);

    return {
      integrationId: integration.id,
      integrationName: integration.integrationName,
      status: integration.status,
      healthMetrics: integration.healthMetrics,
      errorCount: integration.errorCount,
      lastSyncAt: integration.lastSyncAt,
    };
  }
}
