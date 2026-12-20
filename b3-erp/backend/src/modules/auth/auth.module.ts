import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { ActiveCompanyController } from './active-company.controller';
import { AuthController } from './auth.controller';
import { ItAdminModule } from '../it-admin/it-admin.module';
import { LocalStrategy } from './strategies/local.strategy';
import { JwtStrategy } from './strategies/jwt.strategy';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../it-admin/entities/user.entity';
import { MfaService } from './mfa/mfa.service';
import { SsoConnection } from './sso/sso-connection.entity';
import { SsoService } from './sso/sso.service';
import { SsoAdminController, SsoController } from './sso/sso.controller';

@Module({
    imports: [
        ItAdminModule,
        TypeOrmModule.forFeature([User, SsoConnection]),
        PassportModule,
        JwtModule.registerAsync({
            imports: [ConfigModule],
            useFactory: async (configService: ConfigService) => {
                const secret = configService.get<string>('JWT_SECRET');
                if (!secret) {
                    throw new Error('JWT_SECRET environment variable is not defined');
                }
                return {
                    secret,
                    signOptions: { expiresIn: configService.get<string>('JWT_EXPIRES_IN', '1d') },
                };
            },

            inject: [ConfigService],
        }),
    ],
    providers: [AuthService, MfaService, SsoService, LocalStrategy, JwtStrategy],
    controllers: [AuthController, ActiveCompanyController, SsoController, SsoAdminController],
    exports: [AuthService],
})
export class AuthModule { }
