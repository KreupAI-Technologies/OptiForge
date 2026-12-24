import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UnitOfMeasure, UOMType } from '../entities/uom.entity';
import { CompanySeeder } from '../../../common/seeding';

@CompanySeeder('reference', 10)
@Injectable()
export class UomSeederService {
  private readonly logger = new Logger(UomSeederService.name);

  constructor(
    @InjectRepository(UnitOfMeasure)
    private readonly uomRepository: Repository<UnitOfMeasure>,
  ) {}

  async seedCompany(): Promise<void> {
    await this.seedUOMs();
  }

  async seedUOMs(): Promise<void> {
    this.logger.log('Seeding units of measure...');

    const uoms = [
      {
        uomCode: 'PCS',
        uomName: 'Pieces',
        uomType: UOMType.QUANTITY,
        symbol: 'pcs',
        description: 'Individual countable units',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'KG',
        uomName: 'Kilograms',
        uomType: UOMType.WEIGHT,
        symbol: 'kg',
        description: 'Metric unit of mass equal to 1000 grams',
        allowFractional: true,
        decimalPlaces: 3,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'GM',
        uomName: 'Grams',
        uomType: UOMType.WEIGHT,
        symbol: 'g',
        description: 'Metric unit of mass',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.001, // 1 gram = 0.001 kg
        isActive: true,
      },
      {
        uomCode: 'MTR',
        uomName: 'Meters',
        uomType: UOMType.LENGTH,
        symbol: 'm',
        description: 'Base metric unit of length',
        allowFractional: true,
        decimalPlaces: 3,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'CM',
        uomName: 'Centimeters',
        uomType: UOMType.LENGTH,
        symbol: 'cm',
        description: 'One hundredth of a meter',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.01, // 1 cm = 0.01 m
        isActive: true,
      },
      {
        uomCode: 'MM',
        uomName: 'Millimeters',
        uomType: UOMType.LENGTH,
        symbol: 'mm',
        description: 'One thousandth of a meter',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.001, // 1 mm = 0.001 m
        isActive: true,
      },
      {
        uomCode: 'LTR',
        uomName: 'Liters',
        uomType: UOMType.VOLUME,
        symbol: 'L',
        description: 'Metric unit of volume',
        allowFractional: true,
        decimalPlaces: 3,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'SQM',
        uomName: 'Square Meters',
        uomType: UOMType.AREA,
        symbol: 'm²',
        description: 'Metric unit of area',
        allowFractional: true,
        decimalPlaces: 4,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'BOX',
        uomName: 'Box',
        uomType: UOMType.QUANTITY,
        symbol: 'box',
        description: 'Standard packaging box unit',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'SET',
        uomName: 'Set',
        uomType: UOMType.QUANTITY,
        symbol: 'set',
        description: 'A complete set of items',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'DOZ',
        uomName: 'Dozen',
        uomType: UOMType.QUANTITY,
        symbol: 'doz',
        description: 'Group of twelve items',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 12, // 1 dozen = 12 pieces
        isActive: true,
      },
      {
        uomCode: 'NOS',
        uomName: 'Numbers',
        uomType: UOMType.QUANTITY,
        symbol: 'nos',
        description: 'Count of items',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'PAIR',
        uomName: 'Pair',
        uomType: UOMType.QUANTITY,
        symbol: 'pair',
        description: 'Two matching items',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 2,
        isActive: true,
      },
      {
        uomCode: 'ROLL',
        uomName: 'Roll',
        uomType: UOMType.QUANTITY,
        symbol: 'roll',
        description: 'Material supplied on a roll',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'SHEET',
        uomName: 'Sheet',
        uomType: UOMType.QUANTITY,
        symbol: 'sheet',
        description: 'Flat sheet of material',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'BAG',
        uomName: 'Bag',
        uomType: UOMType.QUANTITY,
        symbol: 'bag',
        description: 'Material packed in a bag',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'DRUM',
        uomName: 'Drum',
        uomType: UOMType.QUANTITY,
        symbol: 'drum',
        description: 'Material packed in a drum',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'PKT',
        uomName: 'Packet',
        uomType: UOMType.QUANTITY,
        symbol: 'pkt',
        description: 'Items packed in a packet',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'MT',
        uomName: 'Metric Tonnes',
        uomType: UOMType.WEIGHT,
        symbol: 't',
        description: '1000 kilograms',
        allowFractional: true,
        decimalPlaces: 3,
        conversionFactor: 1000,
        isActive: true,
      },
      {
        uomCode: 'FT',
        uomName: 'Feet',
        uomType: UOMType.LENGTH,
        symbol: 'ft',
        description: 'Imperial unit of length',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.3048,
        isActive: true,
      },
      {
        uomCode: 'IN',
        uomName: 'Inches',
        uomType: UOMType.LENGTH,
        symbol: 'in',
        description: 'Imperial unit of length',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.0254,
        isActive: true,
      },
      {
        uomCode: 'RMT',
        uomName: 'Running Meters',
        uomType: UOMType.LENGTH,
        symbol: 'rmt',
        description: 'Length measured along the run',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'SQFT',
        uomName: 'Square Feet',
        uomType: UOMType.AREA,
        symbol: 'ft²',
        description: 'Imperial unit of area',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.092903,
        isActive: true,
      },
      {
        uomCode: 'ML',
        uomName: 'Millilitres',
        uomType: UOMType.VOLUME,
        symbol: 'ml',
        description: 'One thousandth of a litre',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 0.001,
        isActive: true,
      },
      {
        uomCode: 'CUM',
        uomName: 'Cubic Meters',
        uomType: UOMType.VOLUME,
        symbol: 'm³',
        description: '1000 litres',
        allowFractional: true,
        decimalPlaces: 3,
        conversionFactor: 1000,
        isActive: true,
      },
      {
        uomCode: 'HRS',
        uomName: 'Hours',
        uomType: UOMType.TIME,
        symbol: 'h',
        description: 'Time in hours',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 1,
        isActive: true,
      },
      {
        uomCode: 'DAYS',
        uomName: 'Days',
        uomType: UOMType.TIME,
        symbol: 'd',
        description: 'Working day of 8 hours',
        allowFractional: true,
        decimalPlaces: 2,
        conversionFactor: 8,
        isActive: true,
      },
      {
        uomCode: 'MIN',
        uomName: 'Minutes',
        uomType: UOMType.TIME,
        symbol: 'min',
        description: 'One sixtieth of an hour',
        allowFractional: false,
        decimalPlaces: 0,
        conversionFactor: 0.016667,
        isActive: true,
      },
    ];

    for (const uom of uoms) {
      try {
        const existing = await this.uomRepository.findOne({
          where: { uomCode: uom.uomCode },
        });
        if (!existing) {
          await this.uomRepository.save(uom);
          this.logger.log(`Created UOM: ${uom.uomName} (${uom.uomCode})`);
        }
      } catch (error) {
        this.logger.error(`Failed to seed UOM ${uom.uomName}: ${error.message}`);
      }
    }

    this.logger.log('Units of measure seeding completed');
  }
}
