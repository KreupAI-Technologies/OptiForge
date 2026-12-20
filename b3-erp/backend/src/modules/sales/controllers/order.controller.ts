import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { OrderService, ORDER_STEPS, OrderStep } from '../services/order.service';
import { OrderStepDto } from '../dto/order-step.dto';
import { PricingService } from '../services/pricing.service';
import { SalesOrder, OrderStatus } from '../entities/order.entity';
import { SessionActor } from '../../../common/decorators/session-actor.decorator';

@Controller('sales/orders')
export class OrderController {
  constructor(
    private readonly orderService: OrderService,
    private readonly pricingService: PricingService,
  ) {}

  @Post()
  async create(@Body() createOrderDto: Partial<SalesOrder>): Promise<SalesOrder> {
    // An order entered here starts as a draft; confirm and approve are steps,
    // and approval fields are never taken from the body.
    const { status: _s, approvalStatus: _a, approvalHistory: _h, ...body } = createOrderDto ?? {};
    createOrderDto = body;
    return this.orderService.create(createOrderDto);
  }

  // Orders from RFPs are raised when the bid is won: POST sales/rfp/:id/bid/won.

  @Get()
  async findAll(
    @Query('status') status?: OrderStatus,
    @Query('customerId') customerId?: string,
    @Query('salesPersonId') salesPersonId?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ): Promise<SalesOrder[]> {
    return this.orderService.findAll({
      status,
      customerId,
      salesPersonId,
      fromDate,
      toDate,
    });
  }

  @Get('statistics')
  async getStatistics() {
    return this.orderService.getOrderStatistics();
  }

  @Get(':id')
  async findOne(@Param('id') id: string): Promise<SalesOrder> {
    return this.orderService.findOne(id);
  }

  @Get(':id/tracking')
  async trackStatus(@Param('id') id: string) {
    return this.orderService.trackOrderStatus(id);
  }

  @Put(':id')
  async update(
    @Param('id') id: string,
    @Body() updateOrderDto: Partial<SalesOrder>,
  ): Promise<SalesOrder> {
    return this.orderService.update(id, updateOrderDto);
  }

  /** Fulfilment: start-production, ready, ship, deliver, complete, cancel. */
  @Post(':id/steps/:step')
  async advance(
    @Param('id') id: string,
    @Param('step') step: string,
    @Body() body: OrderStepDto,
  ): Promise<SalesOrder> {
    if (!Object.prototype.hasOwnProperty.call(ORDER_STEPS, step)) {
      throw new BadRequestException(`Unknown order step ${step}`);
    }
    return this.orderService.advance(id, step as OrderStep, body ?? {});
  }

  /** Raises the draft sales invoice for the order in finance. */
  @Post(':id/invoice')
  async createInvoice(@Param('id') id: string) {
    return this.orderService.createInvoice(id);
  }

  @Post(':id/validate-po')
  async validatePO(
    @Param('id') id: string,
    @Body() poData: { poNumber: string; poDate: string; poValue: number },
  ) {
    return this.orderService.validatePO(id, poData);
  }

  @Patch(':id/confirm')
  async confirmOrder(
    @Param('id') id: string,
    @SessionActor('confirmedBy') confirmedBy: string,
  ): Promise<SalesOrder> {
    return this.orderService.confirmOrder(id, confirmedBy);
  }

  // Handover to the project team / production: sales/handovers (HandoverService).

  // Pricing Endpoints
  @Post('pricing/calculate')
  async calculatePrice(
    @Body() priceRequest: {
      itemId: string;
      quantity: number;
      customerId: string;
      date?: string;
    },
  ) {
    const date = priceRequest.date ? new Date(priceRequest.date) : new Date();
    return this.pricingService.calculatePrice(
      priceRequest.itemId,
      priceRequest.quantity,
      priceRequest.customerId,
      date,
    );
  }

  @Post('pricing/quote')
  async getQuotePrice(
    @Body() quoteRequest: {
      items: Array<{ itemId: string; quantity: number }>;
      customerId: string;
      date?: string;
    },
  ) {
    const date = quoteRequest.date ? new Date(quoteRequest.date) : new Date();
    return this.pricingService.getQuotePrice(
      quoteRequest.items,
      quoteRequest.customerId,
      date,
    );
  }

  @Get('pricing/quantity-breaks/:itemId')
  async getQuantityBreaks(@Param('itemId') itemId: string) {
    return this.pricingService.getQuantityBreaks(itemId);
  }

  @Post('pricing/validate-margin')
  async validateMargin(
    @Body() marginData: { sellPrice: number; costPrice: number },
  ) {
    return this.pricingService.validateMargin(
      marginData.sellPrice,
      marginData.costPrice,
    );
  }

  @Get('pricing/promotions')
  async getActivePromotions(
    @Query('date') date?: string,
    @Query('itemId') itemId?: string,
  ) {
    const dateObj = date ? new Date(date) : new Date();
    return this.pricingService.getActivePromotions(dateObj, itemId);
  }

  @Get('pricing/history/:itemId')
  async getPriceHistory(@Param('itemId') itemId: string) {
    return this.pricingService.getPriceHistory(itemId);
  }
}
