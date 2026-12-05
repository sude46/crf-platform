import type { AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateDataQueryDto,
  ListDataQueryQuery,
  ResolveDataQueryDto,
} from './dto/data-query.dto';
import {
  DataQueriesService,
  type DataQueryItem,
} from './data-queries.service';

@ApiTags('queries')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('queries')
export class DataQueriesController {
  constructor(private readonly dataQueriesService: DataQueriesService) {}

  @Get()
  @ApiOperation({ summary: '数据质疑列表' })
  list(@Query() query: ListDataQueryQuery): Promise<DataQueryItem[]> {
    return this.dataQueriesService.list(query);
  }

  @Post()
  @ApiOperation({ summary: '发起数据质疑' })
  create(
    @Body() dto: CreateDataQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DataQueryItem> {
    return this.dataQueriesService.create(dto, user);
  }

  @Post(':id/resolve')
  @ApiOperation({ summary: '解决数据质疑' })
  resolve(
    @Param('id') id: string,
    @Body() dto: ResolveDataQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<DataQueryItem> {
    return this.dataQueriesService.resolve(id, dto, user);
  }

  @Post(':id/reopen')
  @ApiOperation({ summary: '重新打开数据质疑' })
  reopen(@Param('id') id: string): Promise<DataQueryItem> {
    return this.dataQueriesService.reopen(id);
  }
}
