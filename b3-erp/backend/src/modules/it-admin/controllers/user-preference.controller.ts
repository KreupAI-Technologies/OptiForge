import { Controller, Get, Put, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ScopedSettingsService } from '../services/scoped-settings.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('user/preferences')
@UseGuards(JwtAuthGuard)
export class UserPreferenceController {
    constructor(
        private readonly scoped: ScopedSettingsService,
    ) { }

    /** The signed-in user's own value of a personal setting (preferences.*). */
    @Get('settings/:key')
    async getSetting(@Param('key') key: string) {
        return this.scoped.read(key, 'user');
    }

    @Put('settings/:key')
    async putSetting(@Param('key') key: string, @Body() body: { value: unknown }) {
        return this.scoped.write(key, body?.value, 'user');
    }

    @Delete('settings/:key')
    async resetSetting(@Param('key') key: string) {
        return this.scoped.reset(key, 'user');
    }
}
