import type { AuthUser } from '@crf/shared';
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
  CreateDeviationDto,
  ListDeviationsQuery,
  ResolveDeviationDto,
  UpdateDeviationDto,
} from './dto/deviation.dto';
import { DeviationsService } from './deviations.service';
import type { DeviationItem } from '@crf/shared';

@ApiTags('deviations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('deviations')
export class DeviationsController {
  constructor(private readonly deviationsService: DeviationsService) {}

  @Get()
  @ApiOperation({ summary: '受试者方案偏离列表' })
  list(@Query() query: ListDeviationsQuery): Promise<DeviationItem[]> {
    return this.deviationsService.list(query.subjectId);
  }

  @Post()
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '登记方案偏离' })
  create(
    @Body() dto: CreateDeviationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DeviationItem> {
    return this.deviationsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '更新方案偏离' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDeviationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DeviationItem> {
    return this.deviationsService.update(id, dto, user);
  }

  @Post(':id/resolve')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '处理方案偏离' })
  resolve(
    @Param('id') id: string,
    @Body() dto: ResolveDeviationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DeviationItem> {
    return this.deviationsService.resolve(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '删除方案偏离记录' })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: boolean }> {
    await this.deviationsService.remove(id, user);
    return { ok: true };
  }
}
