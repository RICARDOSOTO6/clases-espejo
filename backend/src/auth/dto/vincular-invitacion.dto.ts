import { IsNotEmpty, IsString } from 'class-validator';

/** Vincula una cuenta existente a la institución de una invitación. */
export class VincularInvitacionDto {
  @IsString()
  @IsNotEmpty()
  token!: string;
}
