import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrismaModule } from '../prisma/prisma.module';
import { LogisticsSpendService } from './services/logistics-spend.service';

// Entities
import {
  Shipment,
  ShipmentItem,
  DeliveryNote,
  Vehicle,
  Driver,
  Route,
  Trip,
  TrackingEvent,
  FreightCharge,
  TransportCompany,
  DeliveryCoordination,
  FuelRecord,
  NotificationLog,
  VehiclePosition,
} from './entities';

// Controllers
import {
  ShipmentController,
  DeliveryNoteController,
  VehicleController,
  DriverController,
  RouteController,
  TripController,
  TrackingEventController,
  FreightChargeController,
  TransportCompanyController,
  DeliveryCoordinationController,
  FuelRecordController,
} from './controllers';
import { GatePassController } from './controllers/gate-pass.controller';
import { CarrierRateController } from './controllers/carrier-rate.controller';
import { CarrierContractController } from './controllers/carrier-contract.controller';
import { CrossDockOperationController } from './controllers/cross-dock-operation.controller';
import { DockDoorController } from './controllers/dock-door.controller';
import { YardVehicleController } from './controllers/yard-vehicle.controller';
import { PortMasterController } from './controllers/port-master.controller';
import { PackagingTypeController } from './controllers/packaging-type.controller';
import { ConsolidationController } from './controllers/consolidation.controller';
import { NotificationLogController } from './controllers/notification-log.controller';
import { GpsTrackingController } from './controllers/gps-tracking.controller';
import { GpsTrackingService } from './services/gps-tracking.service';

// Services
import {
  ShipmentService,
  DeliveryNoteService,
  VehicleService,
  DriverService,
  RouteService,
  TripService,
  TrackingEventService,
  FreightChargeService,
  TransportCompanyService,
  TransportCompanySeederService,
  VehicleTypeSeederService,
  DeliveryCoordinationService,
  FuelRecordService,
} from './services';
import { ConsolidationService } from './services/consolidation.service';
import { CarrierContractService } from './services/carrier-contract.service';
import { GatePassService } from './services/gate-pass.service';
import { LogisticsManagementService } from './services/logistics-management.service';
import { LogisticsManagementController } from './controllers/logistics-management.controller';
import { NotificationLogService } from './services/notification-log.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { CrossDockOperation, DockDoor, YardVehicle } from './entities/warehouse-yard.entity';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Shipment,
      ShipmentItem,
      DeliveryNote,
      Vehicle,
      Driver,
      Route,
      Trip,
      TrackingEvent,
      FreightCharge,
      TransportCompany,
      DeliveryCoordination,
      FuelRecord,
      NotificationLog,
      DockDoor,
      YardVehicle,
      CrossDockOperation,
      VehiclePosition,
    ]),
  ],
  controllers: [
    ShipmentController,
    DeliveryNoteController,
    VehicleController,
    DriverController,
    RouteController,
    TripController,
    TrackingEventController,
    FreightChargeController,
    TransportCompanyController,
    DeliveryCoordinationController,
    FuelRecordController,
    GatePassController,
    CarrierRateController,
    CarrierContractController,
    CrossDockOperationController,
    DockDoorController,
    YardVehicleController,
    PortMasterController,
    PackagingTypeController,
    ConsolidationController,
    LogisticsManagementController,
    NotificationLogController,
    GpsTrackingController,
  ],
  providers: [
    LogisticsSpendService,
    CarrierContractService,
    ShipmentService,
    DeliveryNoteService,
    VehicleService,
    DriverService,
    RouteService,
    TripService,
    TrackingEventService,
    FreightChargeService,
    TransportCompanyService,
    ConsolidationService,
    GatePassService,
    TransportCompanySeederService,
    VehicleTypeSeederService,
    LogisticsManagementService,
    DeliveryCoordinationService,
    FuelRecordService,
    NotificationLogService,
    GpsTrackingService,
  ],
  exports: [
    ShipmentService,
    DeliveryNoteService,
    VehicleService,
    DriverService,
    RouteService,
    TripService,
    TrackingEventService,
    FreightChargeService,
    TransportCompanyService,
    ConsolidationService,
    GatePassService,
    TransportCompanySeederService,
    VehicleTypeSeederService,
    LogisticsManagementService,
  ],
})
export class LogisticsModule { }
