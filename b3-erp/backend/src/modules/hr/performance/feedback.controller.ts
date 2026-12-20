import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DeclineRequestDto, GiveFeedbackDto, RequestFeedbackDto } from './feedback.dto';
import { FeedbackService } from './feedback.service';

@ApiTags('HR - Feedback')
@Controller('hr/performance/feedback')
export class FeedbackController {
  constructor(private readonly service: FeedbackService) {}

  @Get('received')
  received() {
    return this.service.received();
  }

  @Get('given')
  given() {
    return this.service.given();
  }

  @Post()
  give(@Body() body: GiveFeedbackDto) {
    return this.service.give(body);
  }

  @Get('requests')
  requests() {
    return this.service.requests();
  }

  @Post('requests')
  request(@Body() body: RequestFeedbackDto) {
    return this.service.request(body);
  }

  @Post('requests/:id/decline')
  decline(@Param('id', ParseUUIDPipe) id: string, @Body() body: DeclineRequestDto) {
    return this.service.decline(id, body);
  }

  @Post('requests/:id/withdraw')
  withdraw(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.withdraw(id);
  }
}
