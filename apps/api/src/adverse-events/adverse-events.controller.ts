import type { AdverseEventItem, AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import {
  CreateAdverseEventDto,
  ListAdverseEventsQuery,
  UpdateAdverseEventDto,
} from './dto/adverse-event.dto';
import { AdverseEventsService } from './adverse-events.service';

@ApiTags('adverse-events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('adverse-events')
export class AdverseEventsController {
  constructor(private readonly adverseEventsService: AdverseEventsService) {}

  @Get()
  @ApiOperation({ summary: '受试者不良事件列表' })
  list(@Query() query: ListAdverseEventsQuery): Promise<AdverseEventItem[]> {
    return this.adverseEventsService.list(query.subjectId);
  }

  @Post()
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '登记不良事件' })
  create(
    @Body() dto: CreateAdverseEventDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AdverseEventItem> {
    return this.adverseEventsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '更新不良事件' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAdverseEventDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AdverseEventItem> {
    return this.adverseEventsService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '删除不良事件记录' })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: boolean }> {
    await this.adverseEventsService.remove(id, user);
    return { ok: true };
  }
}
