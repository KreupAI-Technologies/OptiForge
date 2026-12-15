import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DocumentCollection, DocumentStore } from '../../../common/persistence/document-store';

@Injectable()
export class GatePassService {
    // Stored in app_documents (was a process-memory array, lost on restart).
    private readonly gatePasses: DocumentCollection<any>;

    constructor(store: DocumentStore) {
        this.gatePasses = store.collection<any>('logistics.gate-passes');
    }

    async createGatePass(data: {
        type: 'returnable' | 'non-returnable';
        referenceId: string; // Shipment ID or Transfer ID
        vehicleNumber: string;
        driverName: string;
        items: any[];
        issuedBy: string;
    }): Promise<any> {
        const gatePass = {
            id: `GP-${String(await this.gatePasses.nextNumber()).padStart(6, '0')}`,
            ...data,
            status: 'Issued',
            checkOutTime: null,
            checkInTime: null,
            createdAt: new Date(),
        };
        return this.gatePasses.insert(gatePass);
    }

    async recordCheckOut(gatePassId: string, securityGuardId: string): Promise<any> {
        const pass = await this.gatePasses.get(gatePassId);
        if (!pass) {
            throw new NotFoundException(`Gate Pass with ID ${gatePassId} not found`);
        }

        if (pass.status !== 'Issued') {
            throw new BadRequestException(`Gate Pass ${gatePassId} is not in Issued state`);
        }

        pass.status = 'Checked Out';
        pass.checkOutTime = new Date();
        pass.securityGuardOut = securityGuardId;

        return this.gatePasses.save(pass);
    }

    async recordCheckIn(gatePassId: string, securityGuardId: string): Promise<any> {
        const pass = await this.gatePasses.get(gatePassId);
        if (!pass) {
            throw new NotFoundException(`Gate Pass with ID ${gatePassId} not found`);
        }

        if (pass.type !== 'returnable') {
            throw new BadRequestException(`Gate Pass ${gatePassId} is non-returnable`);
        }

        pass.status = 'Returned';
        pass.checkInTime = new Date();
        pass.securityGuardIn = securityGuardId;

        return this.gatePasses.save(pass);
    }

    async getGatePass(id: string): Promise<any> {
        const pass = await this.gatePasses.get(id);
        if (!pass) {
            throw new NotFoundException(`Gate Pass with ID ${id} not found`);
        }
        return pass;
    }
}
