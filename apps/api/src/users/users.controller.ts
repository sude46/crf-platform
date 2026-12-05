import type { AuthUser, UserAccount } from '@crf/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  @ApiOperation({ summary: '账号列表' })
  list(): Promise<UserAccount[]> {
    return this.usersService.listUsers();
  }

  @Post()
  @RequirePermissions('user:write')
  @ApiOperation({ summary: '新建账号并分配角色' })
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() operator: AuthUser,
  ): Promise<UserAccount> {
    return this.usersService.createUser(dto, operator);
  }

  @Patch(':id')
  @RequirePermissions('user:write')
  @ApiOperation({ summary: '修改账号信息、角色或密码' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() operator: AuthUser,
  ): Promise<UserAccount> {
    return this.usersService.updateUser(id, dto, operator);
  }
}
