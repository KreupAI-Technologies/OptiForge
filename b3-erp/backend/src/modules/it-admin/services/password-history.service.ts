import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import {
  PasswordHistory,
  PasswordChangeReason,
} from '../entities/password-history.entity';

@Injectable()
export class PasswordHistoryService {
  constructor(
    @InjectRepository(PasswordHistory)
    private readonly repository: Repository<PasswordHistory>,
  ) {}

  async createHistory(
    userId: string,
    passwordHash: string,
    reason: PasswordChangeReason,
    changedBy?: string,
    changedByIp?: string,
  ): Promise<PasswordHistory> {
    const history = this.repository.create({
      userId,
      passwordHash,
      changeReason: reason,
      changedBy,
      changedByIp,
    });

    return await this.repository.save(history);
  }

  async getUserHistory(
    userId: string,
    limit: number = 10,
  ): Promise<PasswordHistory[]> {
    return await this.repository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async canUsePassword(
    userId: string,
    newPassword: string,
    historyCount: number = 5,
  ): Promise<boolean> {
    if (historyCount <= 0) return true;
    // passwordHash is select:false on the entity, so it has to be asked for.
    const history = await this.repository
      .createQueryBuilder('h')
      .addSelect('h.passwordHash')
      .where('h.userId = :userId', { userId })
      .orderBy('h.createdAt', 'DESC')
      .take(historyCount)
      .getMany();

    for (const record of history) {
      if (!record.passwordHash) continue;
      if (await bcrypt.compare(newPassword, record.passwordHash)) return false;
    }

    return true;
  }

  async cleanOldHistory(userId: string, keepLast: number = 10): Promise<number> {
    const allHistory = await this.repository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    if (allHistory.length <= keepLast) {
      return 0;
    }

    const toDelete = allHistory.slice(keepLast);
    await this.repository.remove(toDelete);

    return toDelete.length;
  }
}
