import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateMascotaDto } from './create-mascota.dto';

// The owner is set on create (validated as a cliente of the caller clinic) and
// never reassigned afterwards.
export class UpdateMascotaDto extends PartialType(OmitType(CreateMascotaDto, ['id_usuario'])) {}
