import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller()
export class AppController {
  @Get('health')
  health(): { status: string; service: string; time: string } {
    return {
      status: 'ok',
      service: 'crf-api',
      time: new Date().toISOString(),
    };
  }
}
