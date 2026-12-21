import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RecognitionService } from '../services/recognition.service';
import { RecognitionComment } from '../entities/recognition-comment.entity';
import { CreateRecognitionDto, RecognitionCommentDto } from '../dto/recognition.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Recognitions')
@Controller('hr/recognitions')
export class RecognitionController {
  constructor(private readonly service: RecognitionService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('toEmployeeId') toEmployeeId?: string,
    @Query('fromEmployeeId') fromEmployeeId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'company-1'), {
      toEmployeeId,
      fromEmployeeId,
    });
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id);
  }

  /** The sender is the signed-in user. */
  @Post()
  create(@Query('companyId') companyId: string, @Body() body: CreateRecognitionDto) {
    return this.service.create(companyOr(companyId, 'company-1'), body);
  }

  /** Toggles the signed-in user's like. */
  @Post(':id/like')
  like(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.toggleLike(id);
  }

  @Get(':id/comments')
  findComments(@Param('id', ParseUUIDPipe) id: string): Promise<RecognitionComment[]> {
    return this.service.findComments(id);
  }

  @Post(':id/comments')
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RecognitionCommentDto,
  ): Promise<RecognitionComment> {
    return this.service.addComment(id, body);
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
