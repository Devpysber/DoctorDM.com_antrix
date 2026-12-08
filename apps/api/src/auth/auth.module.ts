import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CodesService } from './codes.service';
import { SessionGuard } from './guards';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, CodesService, SessionGuard],
  exports: [AuthService, CodesService, SessionGuard],
})
export class AuthModule {}
