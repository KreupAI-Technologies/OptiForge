import { Controller, Get, Put, Delete, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ScopedSettingsService } from '../services/scoped-settings.service';
import { UserPreferenceService } from '../services/user-preference.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { UserPreference } from '../entities/user-preference.entity';

@Controller('user/preferences')
@UseGuards(JwtAuthGuard)
export class UserPreferenceController {
    constructor(
        private readonly preferenceService: UserPreferenceService,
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

    @Get()
    async getPreferences(@Request() req: any) {
        return this.preferenceService.findByUserId(req.user.id);
    }

    @Put()
    async updatePreferences(@Request() req: any, @Body(new EntityBodyPipe(UserPreference)) body: any) {
        return this.preferenceService.update(req.user.id, body);
    }
}
